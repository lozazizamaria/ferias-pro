/* ===== Integração Google Maps Platform — Ziza ===== */
(function () {
  const KEY_STORAGE = "ferias-pro-gmaps-key";
  const ATTR_ID = "gmp_git_agentskills_v1";

  let loadedKey = null;
  let loadPromise = null;

  function getKey() {
    const stored = (localStorage.getItem(KEY_STORAGE) || "").trim();
    if (stored) return stored;
    const cfg = window.FERIAS_PRO_CONFIG && window.FERIAS_PRO_CONFIG.googleMapsApiKey;
    return (cfg || "").trim();
  }

  function hasKey() {
    return Boolean(getKey());
  }

  function setKey(newKey) {
    const clean = (newKey || "").trim();
    if (clean) localStorage.setItem(KEY_STORAGE, clean);
    else localStorage.removeItem(KEY_STORAGE);
    const needsReload = Boolean(loadedKey && loadedKey !== clean);
    return { saved: Boolean(clean), needsReload };
  }

  function installBootstrap(apiKey) {
    if (window.google?.maps?.importLibrary) return;
    ((g) => {
      var h, a, k, p = "The Google Maps JavaScript API", c = "google", l = "importLibrary", q = "__ib__", m = document, b = window;
      b = b[c] || (b[c] = {});
      var d = b.maps || (b.maps = {}), r = new Set(), e = new URLSearchParams();
      var u = () => h || (h = new Promise(async (f, n) => {
        await (a = m.createElement("script"));
        e.set("libraries", [...r] + "");
        for (k in g) e.set(k.replace(/[A-Z]/g, t => "_" + t[0].toLowerCase()), g[k]);
        e.set("callback", c + ".maps." + q);
        a.src = `https://maps.${c}apis.com/maps/api/js?` + e;
        d[q] = f;
        a.onerror = () => { h = null; loadPromise = null; n(new Error(p + " não pôde ser carregada.")); };
        a.nonce = m.querySelector("script[nonce]")?.nonce || "";
        m.head.append(a);
      }));
      d[l] ? console.warn(p + " already loaded.") : (d[l] = (f, ...n) => r.add(f) && u().then(() => d[l](f, ...n)));
    })({
      key: apiKey,
      v: "weekly",
      language: "pt-BR",
      region: "BR"
    });
  }

  async function ensureLoaded() {
    const apiKey = getKey();
    if (!apiKey) throw new Error("NO_API_KEY");
    if (loadedKey && loadedKey !== apiKey) {
      throw new Error("KEY_CHANGED_RELOAD_REQUIRED");
    }
    if (!loadPromise) {
      loadedKey = apiKey;
      installBootstrap(apiKey);
      loadPromise = Promise.all([
        google.maps.importLibrary("core"),
        google.maps.importLibrary("routes"),
        google.maps.importLibrary("places")
      ]).catch(err => {
        loadPromise = null;
        throw err;
      });
    }
    await loadPromise;
    return google.maps;
  }

  function formatWaypointInput(textOrPlace) {
    if (!textOrPlace) return "";
    if (typeof textOrPlace !== "string") return textOrPlace;
    const t = textOrPlace.trim();
    if (!t) return "";
    /* v219 (M-08): sem sufixo ", Brasil" forçado — destinos internacionais ("Paris",
       "Lisboa") eram levados para o Brasil. As rotas já pedem region: "br", que dá
       preferência ao Brasil sem impedir o resto do mundo. */
    return t;
  }

  function mapEmissionType(powertrain) {
    switch (powertrain) {
      case "BEV": return "ELECTRIC";
      case "PHEV":
      case "HEV": return "HYBRID";
      default: return "GASOLINE";
    }
  }

  function parseTollMoney(tollInfo, legs) {
    let info = tollInfo;
    if (!info && Array.isArray(legs)) {
      const legPrices = legs.flatMap(l => l.travelAdvisory?.tollInfo?.estimatedPrices || l.travelAdvisory?.tollInfo?.estimatedPrice || []);
      if (legPrices.length) info = { estimatedPrices: legPrices };
    }
    if (!info) return { hasTolls: false, tollKnown: true, tollCost: 0, currency: "BRL" };
    const prices = info.estimatedPrices || info.estimatedPrice || [];
    if (!prices.length) {
      return { hasTolls: true, tollKnown: false, tollCost: null, currency: "BRL" };
    }
    const norm = prices.map(p => (p && typeof p.toJSON === "function" ? p.toJSON() : p));
    const brl = norm.filter(p => (p.currencyCode || p.currency || "BRL") === "BRL");
    const list = brl.length ? brl : norm;
    let total = 0;
    let currency = "BRL";
    for (const p of list) {
      currency = p.currencyCode || p.currency || "BRL";
      total += Number(p.units || 0) + Number(p.nanos || 0) / 1e9;
    }
    return {
      hasTolls: true,
      tollKnown: true,
      tollCost: Math.round(total * 100) / 100,
      currency
    };
  }

  async function computeTripRoute({ origin, destination, intermediates = [], params = {}, vehicle = {}, travelMode = "DRIVING", transitPreference = null }) {
    await ensureLoaded();
    const { Route } = await google.maps.importLibrary("routes");

    if (travelMode === "TRANSIT") {
      const transitReq = {
        origin: formatWaypointInput(origin),
        destination: formatWaypointInput(destination),
        travelMode: "TRANSIT",
        language: "pt-BR",
        region: "br",
        fields: [
          "distanceMeters",
          "durationMillis",
          "staticDurationMillis",
          "description",
          "legs",
          "path",
          "viewport",
          "warnings"
        ],
        internalUsageAttributionIds: [ATTR_ID]
      };
      if (transitPreference) {
        transitReq.transitPreference = { allowedTravelModes: [transitPreference] };
      }
      try {
        const { routes } = await Route.computeRoutes(transitReq);
        if (routes && routes.length) {
          const route = routes[0];
          const km = Math.round((route.distanceMeters || 0) / 1000);
          const ms = route.durationMillis ?? route.staticDurationMillis ?? 0;
          return {
            km,
            driveMinutes: Math.round(ms / 60000),
            toll: { hasTolls: false, tollKnown: true, tollCost: 0, currency: "BRL" },
            description: route.description || "Transporte público / coletivo",
            warnings: route.warnings || [],
            travelModeUsed: "TRANSIT",
            route
          };
        }
      } catch {}
      // Fallback rodoviário caso trecho intermunicipal não possua grade GTFS no Google Transit
      const roadFallback = await computeTripRoute({ origin, destination, params: { ...params, avoidTolls: false }, vehicle, travelMode: "DRIVING" });
      roadFallback.travelModeUsed = "DRIVING_ESTIMATE";
      roadFallback.toll = { hasTolls: false, tollKnown: true, tollCost: 0, currency: "BRL" };
      return roadFallback;
    }

    const routeModifiers = {
      avoidTolls: Boolean(params.avoidTolls),
      avoidHighways: Boolean(params.avoidHighways),
      avoidFerries: Boolean(params.avoidFerries),
      vehicleInfo: { emissionType: mapEmissionType(vehicle.powertrain) }
    };
    if (params.tollPass && !params.avoidTolls) {
      routeModifiers.tollPasses = [params.tollPass];
    }

    const request = {
      origin: formatWaypointInput(origin),
      destination: formatWaypointInput(destination),
      travelMode: "DRIVING",
      routingPreference: params.trafficAware !== false ? "TRAFFIC_AWARE" : "TRAFFIC_UNAWARE",
      extraComputations: ["TOLLS"],
      routeModifiers,
      language: "pt-BR",
      region: "br",
      fields: [
        "distanceMeters",
        "durationMillis",
        "staticDurationMillis",
        "travelAdvisory",
        "description",
        "legs",
        "path",
        "viewport",
        "warnings"
      ],
      internalUsageAttributionIds: [ATTR_ID]
    };

    if (intermediates && intermediates.length) {
      request.intermediates = intermediates.map(wp => ({
        location: formatWaypointInput(wp)
      }));
    }

    const { routes } = await Route.computeRoutes(request);
    if (!routes || !routes.length) {
      throw new Error("Nenhuma rota encontrada entre origem e destino.");
    }

    const route = routes[0];
    const km = Math.round((route.distanceMeters || 0) / 1000);
    const ms = route.durationMillis ?? route.staticDurationMillis ?? 0;
    const driveMinutes = Math.round(ms / 60000);
    const toll = parseTollMoney(route.travelAdvisory?.tollInfo, route.legs);

    return {
      km,
      driveMinutes,
      toll,
      description: route.description || "",
      warnings: route.warnings || [],
      travelModeUsed: "DRIVING",
      route
    };
  }

  async function renderRouteOnMap(container, route, isDark) {
    if (!container || !route) return null;
    await ensureLoaded();
    const { Map, Polyline } = await google.maps.importLibrary("maps");
    await google.maps.importLibrary("marker");

    container.innerHTML = "";
    const mapDiv = document.createElement("div");
    mapDiv.style.width = "100%";
    mapDiv.style.height = "100%";
    container.appendChild(mapDiv);

    const scheme = isDark ? "DARK" : "LIGHT";
    const map = new Map(mapDiv, {
      mapId: "DEMO_MAP_ID",
      colorScheme: scheme,
      center: { lat: -15.79, lng: -47.88 },
      zoom: 4,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true,
      internalUsageAttributionIds: [ATTR_ID]
    });

    const polylines = route.createPolylines ? route.createPolylines({ colorScheme: scheme }) : [];
    if (polylines.length) {
      polylines.forEach(p => p.setMap(map));
    } else if (route.path && route.path.length) {
      new Polyline({
        path: route.path,
        strokeColor: "#06b6d4",
        strokeWeight: 5,
        strokeOpacity: 0.9,
        map
      });
    }

    if (route.createWaypointAdvancedMarkers) {
      await route.createWaypointAdvancedMarkers({ map });
    }

    if (route.viewport) {
      map.fitBounds(route.viewport, 36);
    }
    return map;
  }

  function attachAutocomplete(inputEl, listEl, onSelect) {
    if (!inputEl || !listEl) return { getSelectedPlace: () => null, clearSelected: () => {} };
    let sessionToken = null;
    let selectedPlace = null;
    let selectedText = "";
    let debounceTimer = null;
    let latestReqId = 0;

    function closeList() {
      listEl.innerHTML = "";
      listEl.hidden = true;
    }

    inputEl.addEventListener("input", () => {
      if (inputEl.value.trim() !== selectedText) {
        selectedPlace = null;
      }
      clearTimeout(debounceTimer);
      const val = inputEl.value.trim();
      if (!hasKey() || val.length < 3) {
        closeList();
        return;
      }
      debounceTimer = setTimeout(async () => {
        const reqId = ++latestReqId;
        try {
          await ensureLoaded();
          const { AutocompleteSessionToken, AutocompleteSuggestion } = await google.maps.importLibrary("places");
          if (!sessionToken) sessionToken = new AutocompleteSessionToken();
          const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: val,
            sessionToken,
            language: "pt-BR",
            region: "br",
            internalUsageAttributionIds: [ATTR_ID]
          });
          if (reqId !== latestReqId) return;
          listEl.innerHTML = "";
          if (!suggestions || !suggestions.length) {
            closeList();
            return;
          }
          suggestions.slice(0, 5).forEach(s => {
            const pred = s.placePrediction;
            if (!pred) return;
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "ac-item";
            btn.textContent = pred.text.toString();
            btn.onmousedown = async (ev) => {
              ev.preventDefault();
              try {
                const place = pred.toPlace();
                await place.fetchFields({ fields: ["displayName", "formattedAddress", "location"] });
                sessionToken = new AutocompleteSessionToken();
                const display = place.formattedAddress || place.displayName || pred.text.toString();
                inputEl.value = display;
                selectedPlace = place;
                selectedText = display.trim();
                closeList();
                if (onSelect) onSelect(place, display);
              } catch {
                inputEl.value = pred.text.toString();
                selectedPlace = null;
                closeList();
                if (onSelect) onSelect(null, inputEl.value);
              }
            };
            listEl.appendChild(btn);
          });
          listEl.hidden = !listEl.children.length;
        } catch {
          closeList();
        }
      }, 280);
    });

    inputEl.addEventListener("blur", () => {
      setTimeout(closeList, 160);
    });

    return {
      getSelectedPlace: () => (inputEl.value.trim() === selectedText ? selectedPlace : null),
      clearSelected: () => { selectedPlace = null; selectedText = ""; closeList(); }
    };
  }

  function buildLegUrl(from, to, mode = "driving") {
    if (!from || !to) return "https://www.google.com/maps";
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(formatWaypointInput(from))}&destination=${encodeURIComponent(formatWaypointInput(to))}&travelmode=${encodeURIComponent(mode)}`;
  }

  function buildFullRouteUrl(trips) {
    const pts = [];
    trips.forEach(a => {
      if (a.from && pts[pts.length - 1] !== a.from) pts.push(a.from);
      if (a.to && pts[pts.length - 1] !== a.to) pts.push(a.to);
    });
    if (pts.length < 2) return null;
    // Google Maps URL supports up to ~10 waypoints cleanly in /dir/ path
    return "https://www.google.com/maps/dir/" + pts.slice(0, 12).map(p => encodeURIComponent(formatWaypointInput(p))).join("/");
  }

  async function testApiKey(keyOverride) {
    if (keyOverride !== undefined) setKey(keyOverride);
    await ensureLoaded();
    return computeTripRoute({
      origin: "São Paulo, SP",
      destination: "Campinas, SP",
      params: { trafficAware: false },
      vehicle: { powertrain: "HYBRID" }
    });
  }

  const BUILTIN_CITY_COORDS = {
    "brasilia": { lat: -15.793889, lng: -47.882778, formatted: "Brasília - DF, Brasil" },
    "sao paulo": { lat: -23.55052, lng: -46.633308, formatted: "São Paulo - SP, Brasil" },
    "rio de janeiro": { lat: -22.906847, lng: -43.172896, formatted: "Rio de Janeiro - RJ, Brasil" },
    "belo horizonte": { lat: -19.916681, lng: -43.934493, formatted: "Belo Horizonte - MG, Brasil" },
    "curitiba": { lat: -25.428954, lng: -49.267137, formatted: "Curitiba - PR, Brasil" },
    "porto alegre": { lat: -30.034647, lng: -51.217658, formatted: "Porto Alegre - RS, Brasil" },
    "florianopolis": { lat: -27.59487, lng: -48.54822, formatted: "Florianópolis - SC, Brasil" },
    "navegantes": { lat: -26.898889, lng: -48.654167, formatted: "Navegantes - SC, Brasil" },
    "pirassununga": { lat: -21.996111, lng: -47.425833, formatted: "Pirassununga - SP, Brasil" },
    "campinas": { lat: -22.909938, lng: -47.062633, formatted: "Campinas - SP, Brasil" },
    "sao jose dos campos": { lat: -23.1896, lng: -45.8841, formatted: "São José dos Campos - SP, Brasil" },
    "gaviao peixoto": { lat: -21.8389, lng: -48.4947, formatted: "Gavião Peixoto - SP, Brasil" },
    "anapolis": { lat: -16.328547, lng: -48.953403, formatted: "Anápolis - GO, Brasil" },
    "goiania": { lat: -16.686891, lng: -49.264794, formatted: "Goiânia - GO, Brasil" },
    "salvador": { lat: -12.977749, lng: -38.50163, formatted: "Salvador - BA, Brasil" },
    "recife": { lat: -8.057838, lng: -34.882897, formatted: "Recife - PE, Brasil" },
    "fortaleza": { lat: -3.731862, lng: -38.52667, formatted: "Fortaleza - CE, Brasil" },
    "natal": { lat: -5.79448, lng: -35.211, formatted: "Natal - RN, Brasil" },
    "manaus": { lat: -3.119028, lng: -60.021731, formatted: "Manaus - AM, Brasil" },
    "belem": { lat: -1.455755, lng: -48.49018, formatted: "Belém - PA, Brasil" },
    "canoas": { lat: -29.918889, lng: -51.183611, formatted: "Canoas - RS, Brasil" },
    "gramado": { lat: -29.374636, lng: -50.876435, formatted: "Gramado - RS, Brasil" },
    "guarulhos": { lat: -23.454163, lng: -46.534096, formatted: "Guarulhos - SP, Brasil" },
    "vitoria": { lat: -20.3155, lng: -40.3128, formatted: "Vitória - ES, Brasil" },
    "cuiaba": { lat: -15.601411, lng: -56.097892, formatted: "Cuiabá - MT, Brasil" },
    "campo grande": { lat: -20.469711, lng: -54.620121, formatted: "Campo Grande - MS, Brasil" },
    "maceio": { lat: -9.649849, lng: -35.708949, formatted: "Maceió - AL, Brasil" },
    "linkoping": { lat: 58.410807, lng: 15.621373, formatted: "Linköping, Suécia" },
    "estocolmo": { lat: 59.329323, lng: 18.068581, formatted: "Estocolmo, Suécia" },
    "lisboa": { lat: 38.722252, lng: -9.139337, formatted: "Lisboa, Portugal" },
    "madrid": { lat: 40.416775, lng: -3.70379, formatted: "Madrid, Espanha" },
    "paris": { lat: 48.856614, lng: 2.352222, formatted: "Paris, França" },
    "londres": { lat: 51.507351, lng: -0.127758, formatted: "Londres, Reino Unido" },
    "miami": { lat: 25.76168, lng: -80.19179, formatted: "Miami, FL, EUA" },
    "orlando": { lat: 28.538335, lng: -81.379236, formatted: "Orlando, FL, EUA" },
    "nova york": { lat: 40.712775, lng: -74.005973, formatted: "Nova York, NY, EUA" },
    "washington": { lat: 38.907192, lng: -77.036871, formatted: "Washington, DC, EUA" }
  };

  const geocodeCache = new Map();

  function normLocKey(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function lookupBuiltinLocation(query) {
    const k = normLocKey(query);
    if (!k) return null;
    if (BUILTIN_CITY_COORDS[k]) return BUILTIN_CITY_COORDS[k];
    for (const [cityKey, info] of Object.entries(BUILTIN_CITY_COORDS)) {
      if (k.includes(cityKey)) return info;
    }
    return null;
  }

  async function resolvePlaceStandard(rawQuery) {
    const q = String(rawQuery || "").trim();
    if (!q) return null;
    const cacheKey = normLocKey(q);
    if (geocodeCache.has(cacheKey)) return geocodeCache.get(cacheKey);

    if (hasKey()) {
      try {
        await ensureLoaded();
        const { AutocompleteSuggestion } = await google.maps.importLibrary("places");
        const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: q,
          language: "pt-BR",
          region: "br",
          internalUsageAttributionIds: [ATTR_ID]
        });
        const pred = suggestions?.[0]?.placePrediction;
        if (pred) {
          const place = pred.toPlace();
          await place.fetchFields({ fields: ["displayName", "formattedAddress", "location"] });
          const loc = place.location;
          const lat = typeof loc?.lat === "function" ? loc.lat() : Number(loc?.lat);
          const lng = typeof loc?.lng === "function" ? loc.lng() : Number(loc?.lng);
          const formatted = place.formattedAddress || place.displayName || pred.text.toString();
          if (isFinite(lat) && isFinite(lng)) {
            const out = { formatted, lat, lng };
            geocodeCache.set(cacheKey, out);
            geocodeCache.set(normLocKey(formatted), out);
            return out;
          }
        }
      } catch {}
    }

    const builtin = lookupBuiltinLocation(q);
    if (builtin) {
      const out = { formatted: builtin.formatted, lat: builtin.lat, lng: builtin.lng };
      geocodeCache.set(cacheKey, out);
      return out;
    }

    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=pt-BR&q=${encodeURIComponent(q)}`;
      const fetcher = window.MyPlanUtils?.fetchWithTimeout || ((u, o) => fetch(u, o));
      const res = await fetcher(url, { headers: { Accept: "application/json" } }, 10000);
      if (res.ok) {
        const arr = await res.json();
        if (Array.isArray(arr) && arr[0]) {
          const lat = parseFloat(arr[0].lat);
          const lng = parseFloat(arr[0].lon);
          const parts = String(arr[0].display_name || q).split(",").map(s => s.trim()).filter(Boolean);
          const formatted = parts.length > 3 ? `${parts[0]}, ${parts[1]} - ${parts[parts.length - 1]}` : (arr[0].display_name || q);
          if (isFinite(lat) && isFinite(lng)) {
            const out = { formatted, lat, lng };
            geocodeCache.set(cacheKey, out);
            geocodeCache.set(normLocKey(formatted), out);
            return out;
          }
        }
      }
    } catch {}
    return null;
  }

  window.FeriasMaps = {
    getKey,
    hasKey,
    setKey,
    ensureLoaded,
    computeTripRoute,
    renderRouteOnMap,
    attachAutocomplete,
    resolvePlaceStandard,
    // v218 (A-22): o Mapa Pessoal chama geocodeLocation (cidades fora da lista fixa)
    geocodeLocation: resolvePlaceStandard,
    lookupBuiltinLocation,
    buildLegUrl,
    buildFullRouteUrl,
    testApiKey
  };
})();
