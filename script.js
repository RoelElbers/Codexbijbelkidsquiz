// © 2026 Bijbelkids Quiz (bijbelkidsquiz.nl). Vrij te gebruiken voor les, catechese en Bijbelgroep; zie auteursrecht.html. Alle overige rechten voorbehouden.

// --- Testversie -------------------------------------------------------------
// Toont een rustig "TESTVERSIE"-lint linksonder op het startscherm zolang dit
// true is. Gaat pas op false bij de openbare release op 1 oktober 2026 — niet
// eerder, ook niet als de game al af is. Tot die datum is de site wel
// bereikbaar, maar nog niet openbaar aangekondigd.
const BETA_MODUS = false;

// --- Plakboek (fase 1: sterren) ---------------------------------------------
// Zolang dit false is, is het plakboek onzichtbaar en wordt er niets
// bijgehouden. Testen kan met ?plakboek=aan in de URL, zoals ?afstel=aan.
// Alle plakboekcode kijkt naar plakboekAan, nooit rechtstreeks naar de vlag.
const PLAKBOEK_ACTIEF = false;
const plakboekAan = PLAKBOEK_ACTIEF ||
    new URLSearchParams(window.location.search).get("plakboek") === "aan";

// --- Geluid -----------------------------------------------------------------
// Eenvoudig klikgeluid, in code opgewekt — geen geluidsbestand nodig, werkt ook
// via file:///. De AAN/UIT-stand wordt onthouden in localStorage (standaard aan).
let audioCtx = null;
let geluidAan = (localStorage.getItem("geluidAan") !== "uit");
// Zaalmuziek heeft een eigen schakelaar, los van de klikjes (standaard aan).
let muziekAan = (localStorage.getItem("muziekAan") !== "uit");

function speelKlik() {
    if (!geluidAan) return;
    try {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (audioCtx.state === "suspended") audioCtx.resume();
        const t = audioCtx.currentTime;
        const duur = 0.05;
        // Zachte, korte ruis door een laagdoorlaatfilter = een rustig "tok",
        // zonder de scherpe hoge tik. Zachte aanzet en uitloop maken het vriendelijk.
        const buffer = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * duur), audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        const bron = audioCtx.createBufferSource();
        bron.buffer = buffer;
        const filter = audioCtx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 1100;
        const gain = audioCtx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.10, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + duur);
        bron.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        bron.start(t);
        bron.stop(t + duur);
    } catch (e) {
        // Lukt audio niet, dan gewoon negeren.
    }
}

// Eén luisteraar voor alle klikbare elementen, zodat we niet elke knop apart
// hoeven aan te passen.
document.addEventListener("click", (e) => {
    if (e.target.closest("button, [onclick]")) {
        speelKlik();
    }
});

// --- Muziek in de zalen -----------------------------------------------------
// De Schatkamer en de albumzaal delen één lijst, zodat het nummer doorloopt als
// een kind via de doorgang van de ene zaal naar de andere gaat: startZaalMuziek
// met de lijst die al speelt doet niets. Een nummer toevoegen of vervangen =
// alleen de lijst aanpassen. Krijgt een zaal later een eigen lijst, dan roept
// die startZaalMuziek(EIGEN_LIJST) aan bij binnenkomst en stopZaalMuziek() bij
// het verlaten; de speler zelf blijft hetzelfde.
const ZALEN_MUZIEK = [
    { titel: "Gloria", bestand: "audio/schatkamer/gloria-1.mp3" },
    { titel: "Gloria", bestand: "audio/schatkamer/gloria-2.mp3" }
];

// Achtergrondmuziek, dus rustig. Fades in seconden.
const ZAAL_MUZIEK_VOLUME = 0.5;
const ZAAL_MUZIEK_FADE_IN = 2;
const ZAAL_MUZIEK_FADE_UIT = 1;
const ZAAL_MUZIEK_CROSSFADE = 2;
const ZAAL_MUZIEK_VOORLADEN = 20;   // zoveel seconden voor het einde het volgende nummer laden

// Volume en fades lopen via een GainNode van de Web Audio API, niet via
// audio.volume: op iPad/iPhone is audio.volume alleen-lezen. Uitzondering:
// via file:/// levert Chrome een <audio> in Web Audio alleen stilte af (CORS),
// dus lokaal openen valt terug op audio.volume. Online (https) speelt het
// altijd via de GainNode.
const zaalMuziekViaWebAudio = window.location.protocol !== "file:";

let zaalMuziekGewenst = null;    // de lijst van de zaal waar de speler nu is, ook met muziek uit
let zaalMuziekLijst = null;      // de lijst van de zaal die nu speelt
let zaalMuziekIndex = 0;
let zaalMuziekSpoor = null;      // het nummer dat nu speelt (of infadet)
let zaalMuziekVorige = null;     // het vorige nummer, dat doorspeelt tot het nieuwe klinkt
let zaalMuziekVolgend = null;    // { index, spoor }: het klaargezette volgende nummer
const zaalMuziekUitlopend = new Set();   // sporen die nog uitfaden

function zaalAudioCtx() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
}

// Eén nummer: een <audio> met preload="none", dus er wordt pas iets gedownload
// als het nummer echt gaat spelen of als volgend nummer wordt klaargezet.
function maakZaalSpoor(nummer) {
    const el = new Audio();
    el.preload = "none";
    el.src = nummer.bestand;
    // stopt: wordt uitgefaded of opgeruimd. overgedragen: het volgende nummer
    // is al gestart.
    // blobUrl/afbreken: zie zetVolgendZaalNummerKlaar. gestart: play() is aangeroepen.
    const spoor = { el, gain: null, timer: null, stopt: false, overgedragen: false,
                    gestart: false, blobUrl: null, afbreken: null };
    if (zaalMuziekViaWebAudio) {
        const ctx = zaalAudioCtx();
        spoor.gain = ctx.createGain();
        spoor.gain.gain.value = 0;
        ctx.createMediaElementSource(el).connect(spoor.gain);
        spoor.gain.connect(ctx.destination);
    } else {
        el.volume = 0;
    }
    // Ruim voor het einde het volgende nummer laten laden, en vlak voor het
    // einde starten. Het overnemen zelf gebeurt pas als dat nummer klinkt.
    el.addEventListener("timeupdate", () => {
        if (spoor !== zaalMuziekSpoor || spoor.overgedragen || !el.duration) return;
        const rest = el.duration - el.currentTime;
        if (rest <= ZAAL_MUZIEK_VOORLADEN && !zaalMuziekVolgend) zetVolgendZaalNummerKlaar();
        if (rest <= ZAAL_MUZIEK_CROSSFADE) speelVolgendZaalNummer();
    });
    // Vangnet als timeupdate het moment mist.
    el.addEventListener("ended", () => {
        if (spoor === zaalMuziekSpoor && !spoor.overgedragen) speelVolgendZaalNummer();
    });
    return spoor;
}

// Volume van een spoor in `duur` seconden naar `doel` brengen.
function fadeZaalSpoor(spoor, doel, duur) {
    if (spoor.gain) {
        const g = spoor.gain.gain;
        const nu = audioCtx.currentTime;
        g.cancelScheduledValues(nu);
        g.setValueAtTime(g.value, nu);
        g.linearRampToValueAtTime(doel, nu + duur);
        return;
    }
    clearInterval(spoor.timer);
    const start = spoor.el.volume;
    const t0 = performance.now();
    spoor.timer = setInterval(() => {
        const f = Math.min(1, (performance.now() - t0) / (duur * 1000));
        spoor.el.volume = start + (doel - start) * f;
        if (f >= 1) clearInterval(spoor.timer);
    }, 50);
}

// Spoor uitfaden en daarna stilzetten en opruimen.
function laatZaalSpoorUitlopen(spoor, duur) {
    spoor.stopt = true;
    if (spoor.afbreken) spoor.afbreken.abort();      // een lopende voorlaad-fetch stoppen
    zaalMuziekUitlopend.add(spoor);
    fadeZaalSpoor(spoor, 0, duur);
    setTimeout(() => {
        clearInterval(spoor.timer);
        spoor.el.pause();
        spoor.el.removeAttribute("src");
        spoor.el.load();
        if (spoor.gain) spoor.gain.disconnect();
        // Het nummer in het geheugen vrijgeven, anders groeit dat bij eindeloos
        // afspelen met elk nummer mee.
        if (spoor.blobUrl) URL.revokeObjectURL(spoor.blobUrl);
        spoor.blobUrl = null;
        zaalMuziekUitlopend.delete(spoor);
    }, duur * 1000 + 100);
}

// Het volgende nummer alvast binnenhalen, zodat het bij de overgang meteen
// kan klinken. preload="auto" alleen is niet genoeg: live laadde Chrome er
// niets mee, en Safari op iPad/iPhone negeert preload helemaal. Daarom haalt
// fetch() het hele bestand op; als Blob in het geheugen wordt het de bron van
// het <audio>-element (een blob-URL is same-origin, dus de GainNode werkt
// gewoon). Mislukt de fetch (of via file:///), dan blijft de gewone src staan
// met preload="auto", en begint het nummer zo nodig met de gewone fade-in.
// Is het nummer al gestart voordat de fetch klaar is, dan blijft de gewone src
// staan: een spelend element krijgt geen nieuwe bron.
function zetVolgendZaalNummerKlaar() {
    const index = (zaalMuziekIndex + 1) % zaalMuziekLijst.length;
    const nummer = zaalMuziekLijst[index];
    const spoor = maakZaalSpoor(nummer);
    zaalMuziekVolgend = { index, spoor };
    const valTerug = () => {
        if (spoor.stopt || spoor.gestart) return;
        spoor.el.preload = "auto";
        spoor.el.load();
    };
    if (!window.fetch || !window.AbortController) { valTerug(); return; }
    spoor.afbreken = new AbortController();
    fetch(nummer.bestand, { signal: spoor.afbreken.signal })
        .then((antwoord) => {
            if (!antwoord.ok) throw new Error("HTTP " + antwoord.status);
            return antwoord.blob();
        })
        .then((blob) => {
            spoor.afbreken = null;
            if (spoor.stopt || spoor.gestart) return;
            spoor.blobUrl = URL.createObjectURL(blob);
            spoor.el.src = spoor.blobUrl;
            spoor.el.preload = "auto";
            spoor.el.load();
        })
        .catch(() => {
            spoor.afbreken = null;
            valTerug();
        });
}

// Start een nummer (eventueel een al klaargezet spoor). De fade-in begint pas
// als het echt klinkt, niet bij de klik: op een trage verbinding zou hij
// anders al half voorbij zijn. Tot dan staat het spoor op 0. Pas op dat
// moment gaat ook het vorige nummer uitfaden; tot dan speelt het gewoon door.
// Is het vorige al afgelopen, dan is dit gewoon een fade-in.
function speelZaalNummer(index, klaar) {
    const spoor = klaar || maakZaalSpoor(zaalMuziekLijst[index]);
    const vorige = zaalMuziekSpoor;
    zaalMuziekVorige = vorige;
    zaalMuziekIndex = index;
    zaalMuziekSpoor = spoor;
    spoor.el.addEventListener("playing", () => {
        if (spoor.stopt) return;
        fadeZaalSpoor(spoor, ZAAL_MUZIEK_VOLUME, vorige ? ZAAL_MUZIEK_CROSSFADE : ZAAL_MUZIEK_FADE_IN);
        if (zaalMuziekVorige === vorige) zaalMuziekVorige = null;
        if (vorige && !vorige.stopt) laatZaalSpoorUitlopen(vorige, vorige.el.ended ? 0 : ZAAL_MUZIEK_CROSSFADE);
    }, { once: true });
    spoor.gestart = true;
    const belofte = spoor.el.play();
    if (belofte) belofte.catch(() => {});   // geweigerd of geen bestand: gewoon stil
}

// Naar het volgende nummer in de lijst (na het laatste weer het eerste).
function speelVolgendZaalNummer() {
    if (!zaalMuziekLijst || !zaalMuziekSpoor) return;
    zaalMuziekSpoor.overgedragen = true;
    if (!zaalMuziekVolgend) zetVolgendZaalNummerKlaar();
    const { index, spoor } = zaalMuziekVolgend;
    zaalMuziekVolgend = null;
    speelZaalNummer(index, spoor);
}

// Bij binnenkomst in een zaal: begin met een willekeurig nummer, daarna om en
// om door de lijst. Met de muziek uit (Instellingen) blijft het stil; de zaal
// wordt wel onthouden, zodat aanzetten in die zaal meteen laat infaden.
function startZaalMuziek(lijst) {
    zaalMuziekGewenst = lijst;
    if (!muziekAan || !lijst || lijst.length === 0) return;
    if (zaalMuziekLijst === lijst && zaalMuziekSpoor) return;   // speelt al
    zetZaalMuziekStil();
    zaalMuziekLijst = lijst;
    try {
        speelZaalNummer(Math.floor(Math.random() * lijst.length), null);
    } catch (e) {
        // Lukt audio niet, dan gewoon stil.
    }
}

// Bij het verlaten van een zaal.
function stopZaalMuziek() {
    zaalMuziekGewenst = null;
    zetZaalMuziekStil();
}

// Alles uitfaden en stilzetten: het huidige nummer, een vorig nummer dat nog
// op de overname wacht en een klaargezet volgend nummer. De zaal blijft
// onthouden (voor Muziek: uit/aan).
function zetZaalMuziekStil() {
    zaalMuziekSporen().forEach((s) => { if (!s.stopt) laatZaalSpoorUitlopen(s, ZAAL_MUZIEK_FADE_UIT); });
    if (zaalMuziekVolgend) laatZaalSpoorUitlopen(zaalMuziekVolgend.spoor, 0);
    zaalMuziekVolgend = null;
    zaalMuziekVorige = null;
    zaalMuziekSpoor = null;
    zaalMuziekLijst = null;
}

// Alle sporen die nu (kunnen) klinken.
function zaalMuziekSporen() {
    const sporen = new Set(zaalMuziekUitlopend);
    if (zaalMuziekSpoor) sporen.add(zaalMuziekSpoor);
    if (zaalMuziekVorige) sporen.add(zaalMuziekVorige);
    return [...sporen];
}

// Tab of app op de achtergrond: pauzeren. Terug: verder waar hij was.
document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
        zaalMuziekSporen().forEach((s) => s.el.pause());
    } else if (zaalMuziekSpoor) {
        if (zaalMuziekViaWebAudio) zaalAudioCtx();
        zaalMuziekSporen().filter((s) => !s.stopt && !s.el.ended).forEach((s) => {
            const belofte = s.el.play();
            if (belofte) belofte.catch(() => {});
        });
    }
});

const fullscreenBtn = document.getElementById("fullscreen-btn");

fullscreenBtn.addEventListener("click", () => {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen();
    } else {
        document.exitFullscreen();
    }
});

// Op apparaten zonder Fullscreen-API (o.a. Safari op iPhone) doet de knop niets;
// verberg hem dan zodat er geen dode knop op het scherm staat.
if (!document.fullscreenEnabled) {
    fullscreenBtn.style.display = "none";
}

// --- Eigen zoom in schermvullend ---------------------------------------------
// In de gewone browser werkt zoomen met twee vingers vanzelf; in schermvullend
// zet Chrome dat uit. Daar nemen wij het over, alleen bij aanraking en alleen
// op het startscherm (scherm 1 en 2) en in de Schatkamer (zaal en vitrines).
// Zelfde aanpak als koppelKaartZoom().
//
// LET OP: alle overlays en de schermvullend-knop zijn position: fixed en staan
// binnen #game-container. Met een transform daarop verspringen ze. Op 1x is de
// transform daarom helemaal weg (geen scale(1)), en alles wat een ander scherm
// opent of sluit, roept eerst zoomHeelBeeld() aan.
const EIGEN_ZOOM_MAX = 4;
// Factor, en de plek van de linkerbovenhoek van het beeld op het scherm (px).
const eigenZoom = { z: 1, x: 0, y: 0, doel: null };
let eigenZoomGebaar = null;
const eigenZoomWijzers = new Map();     // pointerId -> { x, y }

// Het scherm dat nu gezoomd mag worden, of null. doel krijgt de transform,
// beeld is het geschilderde vlak waarvan de rand de grens is.
function eigenZoomScherm() {
    if (!document.fullscreenElement || afstelModus) return null;
    const open = (el) => !!el && !!el.style.display && el.style.display !== "none";
    const zaal = document.getElementById("zaal-scherm");
    const vitrine = document.getElementById("schatkamer-scherm");
    const plank = document.getElementById("boekenplank");
    const anders = [...document.querySelectorAll(".quiz-overlay, .schatkamer-overlay, .avatar-detail-overlay, .album-venster")]
        .some((el) => el !== zaal && el !== vitrine && open(el));
    if (anders || (plank && plank.classList.contains("zichtbaar"))) return null;
    if (open(vitrine)) return { naam: "vitrine", doel: vitrine, beeld: vitrine.querySelector(".schatkamer-vitrine") };
    if (open(zaal)) return { naam: "zaal", doel: zaal, beeld: zaal.querySelector(".sk-zaal") };
    const start = document.getElementById("game-container");
    return { naam: "start" + huidigNtScherm, doel: start, beeld: start };
}

// Meteen terug naar het hele beeld, zonder animatie. Breekt ook een lopend
// gebaar af; een vinger die nog op het scherm staat, doet dan niets meer.
function zoomHeelBeeld() {
    if (eigenZoom.doel) {
        eigenZoom.doel.style.transform = "";
        eigenZoom.doel.style.transformOrigin = "";
        eigenZoom.doel.classList.remove("eigen-zoom-beweegt");
    }
    eigenZoom.z = 1;
    eigenZoom.doel = null;
    eigenZoomGebaar = null;
    eigenZoomWijzers.clear();
    document.documentElement.classList.remove("eigen-zoom-in");
}

(function koppelEigenZoom() {
    let gesleept = false;
    let schermNaam = "";

    // De plaats van doel en beeld op 1x, vers gemeten zonder transform.
    function meet(scherm) {
        const oud = scherm.doel.style.transform;
        scherm.doel.style.transform = "none";
        const d = scherm.doel.getBoundingClientRect(), b = scherm.beeld.getBoundingClientRect();
        scherm.doel.style.transform = oud;
        return { dx: d.left, dy: d.top, x: b.left, y: b.top, breedte: b.width, hoogte: b.height };
    }

    // Vult het beeld het scherm, dan blijft er geen rand open; anders staat
    // het in het midden.
    function klem(plek, maat, ruimte) {
        if (maat <= ruimte) return (ruimte - maat) / 2;
        return Math.min(0, Math.max(ruimte - maat, plek));
    }

    function zet(scherm, basis, z, x, y) {
        z = Math.min(EIGEN_ZOOM_MAX, Math.max(1, z));
        const stijl = scherm.doel.style;
        const ingezoomd = z > 1.001;
        eigenZoom.z = ingezoomd ? z : 1;
        if (ingezoomd) {
            const wortel = document.documentElement;
            eigenZoom.x = klem(x, basis.breedte * z, wortel.clientWidth);
            eigenZoom.y = klem(y, basis.hoogte * z, wortel.clientHeight);
            eigenZoom.doel = scherm.doel;
            const tx = eigenZoom.x - basis.dx - (basis.x - basis.dx) * z;
            const ty = eigenZoom.y - basis.dy - (basis.y - basis.dy) * z;
            stijl.transformOrigin = "0 0";
            stijl.transform = "translate(" + tx + "px, " + ty + "px) scale(" + z + ")";
        } else {
            eigenZoom.x = basis.x;
            eigenZoom.y = basis.y;
            eigenZoom.doel = null;
            stijl.transform = "";
            stijl.transformOrigin = "";
        }
        // Tijdens het gebaar schuift Chrome een kant-en-klare laag; daarna weg,
        // zodat het beeld weer scherp wordt getekend.
        scherm.doel.classList.toggle("eigen-zoom-beweegt", ingezoomd && !!eigenZoomGebaar);
        document.documentElement.classList.toggle("eigen-zoom-in", ingezoomd);
    }

    function startGebaar() {
        const p = [...eigenZoomWijzers.values()];
        const scherm = p.length ? eigenZoomScherm() : null;
        // Niet tijdens de in- en uitzoom van de Schatkamer zelf.
        if (!scherm || !scherm.beeld || scherm.beeld.classList.contains("zoomt") ||
            scherm.doel.matches(".zoom-entree, .zoom-exit")) {
            eigenZoomGebaar = null;
            return;
        }
        const basis = meet(scherm);
        if (eigenZoom.z === 1) { eigenZoom.x = basis.x; eigenZoom.y = basis.y; }
        if (p.length === 1) {
            eigenZoomGebaar = { soort: "schuif", scherm, basis, sx: p[0].x, sy: p[0].y, x0: eigenZoom.x, y0: eigenZoom.y };
        } else {
            eigenZoomGebaar = {
                soort: "knijp", scherm, basis, z0: eigenZoom.z,
                d0: Math.max(1, Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y)),
                // Het punt van het beeld (op 1x) onder het midden van de vingers.
                cx: ((p[0].x + p[1].x) / 2 - eigenZoom.x) / eigenZoom.z,
                cy: ((p[0].y + p[1].y) / 2 - eigenZoom.y) / eigenZoom.z
            };
        }
    }

    document.addEventListener("pointerdown", (e) => {
        // isPrimary: oude wijzers die nooit een pointerup of pointercancel
        // kregen, mogen een nieuw gebaar niet verstoren.
        if (e.isPrimary) {
            eigenZoomWijzers.clear();
            eigenZoomGebaar = null;
            gesleept = false;
        }
        if (e.pointerType !== "touch" || !eigenZoomScherm()) return;
        if (e.target.closest && e.target.closest("#zoom-heel-knop, #draai-hint")) return;
        eigenZoomWijzers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (eigenZoomWijzers.size > 1) gesleept = true;     // twee vingers: nooit een tik
        startGebaar();
    }, true);

    document.addEventListener("pointermove", (e) => {
        if (!eigenZoomWijzers.has(e.pointerId)) return;
        eigenZoomWijzers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const g = eigenZoomGebaar;
        if (!g) return;
        if (g.soort === "schuif") {
            if (eigenZoom.z === 1) return;
            if (!gesleept) {
                // Drempel: een klein trillen bij een tik telt niet als slepen.
                if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 10) return;
                gesleept = true;
                g.sx = e.clientX;       // vanaf hier meeschuiven, zonder sprong
                g.sy = e.clientY;
            }
            zet(g.scherm, g.basis, eigenZoom.z, g.x0 + e.clientX - g.sx, g.y0 + e.clientY - g.sy);
        } else {
            const p = [...eigenZoomWijzers.values()];
            const d = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y);
            const z = Math.min(EIGEN_ZOOM_MAX, Math.max(1, g.z0 * d / g.d0));
            zet(g.scherm, g.basis, z, (p[0].x + p[1].x) / 2 - g.cx * z, (p[0].y + p[1].y) / 2 - g.cy * z);
        }
    }, true);

    function laatLos(e) {
        if (!eigenZoomWijzers.delete(e.pointerId)) return;
        // Blijft er één vinger over na het knijpen, dan schuift die verder.
        startGebaar();
        if (eigenZoomWijzers.size > 0) return;
        if (eigenZoom.z < 1.05) zoomHeelBeeld();        // bijna uitgeknepen is uitgeknepen
        else if (eigenZoom.doel) eigenZoom.doel.classList.remove("eigen-zoom-beweegt");
    }
    document.addEventListener("pointerup", laatLos, true);
    document.addEventListener("pointercancel", laatLos, true);

    // Na slepen of knijpen geen klik. detail 0 is het toetsenbord of een
    // schermlezer en telt altijd als een echte klik.
    document.addEventListener("click", (e) => {
        if (!gesleept || e.detail === 0) return;
        gesleept = false;
        e.stopPropagation();
        e.preventDefault();
    }, true);

    document.getElementById("zoom-heel-knop").addEventListener("click", zoomHeelBeeld);

    // Vangnet: wisselt het scherm of gaat schermvullend aan of uit, dan altijd
    // het hele beeld. Hier gaat ook html.eigen-zoom aan en uit (touch-action in
    // style.css), zodat quiz en vensters gewoon blijven scrollen.
    function werkBij() {
        const scherm = eigenZoomScherm();
        const naam = scherm ? scherm.naam : "";
        if (naam !== schermNaam) zoomHeelBeeld();
        schermNaam = naam;
        document.documentElement.classList.toggle("eigen-zoom", !!scherm);
    }
    const kijker = new MutationObserver(werkBij);
    document.querySelectorAll(".quiz-overlay, .schatkamer-overlay, .avatar-detail-overlay, .album-venster, #boekenplank, #nt-scherm-2")
        .forEach((el) => kijker.observe(el, { attributes: true, attributeFilter: ["style", "class"] }));
    document.addEventListener("fullscreenchange", werkBij);

    // Draaien: het hele beeld. Een andere venstergrootte (kan midden in een
    // knijpbeweging komen): zelfde stand, met de grenzen van het nieuwe vlak.
    window.matchMedia("(orientation: portrait)").addEventListener("change", zoomHeelBeeld);
    window.addEventListener("resize", () => {
        const scherm = eigenZoom.z > 1 ? eigenZoomScherm() : null;
        if (!scherm) return;
        zet(scherm, meet(scherm), eigenZoom.z, eigenZoom.x, eigenZoom.y);
        if (eigenZoomGebaar) startGebaar();
    });
})();

// --- Draai-hint (telefoon rechtop) ---------------------------------------------
// Of het bericht zichtbaar is, regelt de CSS (orientation: portrait en
// max-width 600px). Hier alleen: de teksten uit NL.draaiHint invullen en dan
// html.draai-hint-klaar zetten, zodat er nooit een lege schil verschijnt; en de
// knop "Toch rechtop spelen", die html.draai-hint-weg zet. Die keuze geldt voor
// de rest van de sessie (sessionStorage); werkt dat niet, dan alleen voor deze
// pagina. Bij een nieuwe sessie verschijnt het bericht weer.
const DRAAI_HINT_SLEUTEL = "draaiHintWeg";

function initDraaiHint() {
    const t = (typeof NL !== "undefined" && NL.draaiHint) || null;
    if (!t || !document.getElementById("draai-hint")) return;
    try {
        if (sessionStorage.getItem(DRAAI_HINT_SLEUTEL) === "1") {
            document.documentElement.classList.add("draai-hint-weg");
        }
    } catch (e) { /* geen sessionStorage: het bericht verschijnt gewoon */ }
    document.getElementById("draai-hint-titel").textContent = t.titel;
    document.getElementById("draai-hint-zin").textContent = t.zin;
    document.getElementById("draai-hint-klein").textContent = t.klein;
    document.getElementById("draai-hint-knop").textContent = t.knop;
    document.documentElement.classList.add("draai-hint-klaar");
}

function verbergDraaiHint() {
    document.documentElement.classList.add("draai-hint-weg");
    try {
        sessionStorage.setItem(DRAAI_HINT_SLEUTEL, "1");
    } catch (e) { /* alleen de class: geldt tot de pagina herlaadt */ }
}

initDraaiHint();

// Nette labels voor de niveaus (intern: beginner/advanced/expert)
// Zichtbare namen van de drie niveaus: de trofeekleuren. De DATASLEUTELS
// (beginner/advanced/expert) blijven ongewijzigd — die zitten in vragenData en
// in controleer-consistentie.py, en veranderen dus niet mee.
const niveauLabels = {
    beginner: "Brons",
    advanced: "Zilver",
    expert: "Goud"
};

// De titel van één boek + niveau, bijv. "Matteüs – Brons" of "1 & 2 Korintiërs
// – Zilver". Eén bron voor Bijbeltraining, Nalezen, de quiz en de hulpzin na
// een niet gehaalde ronde, zodat die nooit uit elkaar lopen.
function boekNiveauTitel(boek, niveau) {
    return `${boek} – ${niveauLabels[niveau]}`;
}

/* Opent een URL in een nieuw tabblad.
   Bewust GEEN derde argument aan window.open: elke featuresstring —
   ook alleen "noopener" — laat de browser een popup openen in plaats
   van een tabblad. De koppeling met dit venster verbreken we daarom
   achteraf met opener = null. */
function openTabblad(url) {
    const nieuw = window.open(url, "_blank");
    if (nieuw) {
        try { nieuw.opener = null; } catch (e) { /* cross-origin: browser regelt het zelf */ }
    }
}

// Vragen georganiseerd per boek en per niveau: vragenData[boek][niveau]
// De koppen hieronder tellen de hele pool.
//
// GESCHIEDENIS — waarom je in dit bestand geen "reeks 12" zult vinden.
// De vragen over woorden en begrippen uit de bijbeltekst zijn geschreven in
// achttien rondes, elk met een eigen thema. Dat was een manier van werken en
// geen indeling van het bestand: de rondes stonden een tijdlang als losse
// push-blokken achter de pools, en zijn in september 2026 opgenomen in de pool
// van hun eigen boek en niveau. Daar zijn ze aan niets meer te herkennen, en
// dat is de bedoeling — een vraag hoort bij zijn boek, niet bij de ronde
// waarin hij toevallig geschreven is. Zoeken naar een reeksnummer levert dus
// niets op; de git-historie bewaart wat waar vandaan kwam.
//
// Het doel was elke ronde hetzelfde: het kind komt een woord tegen dat het nog
// niet kende, met het bijbelvers als inleiding, en kent het daarna.
//
// De thema's per ronde:
//    1  algemeen (expert)
//    2  algemeen (expert)
//    3  brieven en Openbaring
//    4  algemeen (expert)
//    5  gebruiken, offers en geld rond de tempel
//    6  beroepen, gewoonten en het schrijven van brieven
//    7  gebruiken aan tafel, bij rouw en op het land
//    8  tempel, feesten en kleding
//    9  huizen, land en geld in de gelijkenissen
//   10  ambachten, dieren en het meer van Galilea
//   11  trouwen, gastvrijheid en godsdienstige gebruiken
//   12  aanvulling op beginnerniveau voor Petrus & Judas, Timoteüs & Titus
//       en Openbaring
//   13  plaatsen, volken en de eerste gemeenten
//   14  onderwijs, recht en reizen
//   15  tijd, bestuur en het graf
//   16  woorden en gebruiken uit de brieven
//   17  de beeldtaal van Openbaring
//   18  woorden uit de brieven van Johannes en Tessalonicenzen
//
// Buiten de nummering liep nog een losse ronde over de drie talen van Israël.
const vragenData = {
    // Matteüs — vragenpool (87 vragen: beginner 24, advanced 22, expert 41)
    "Matteüs": {
        beginner: [
            {
                vraag: "In welke stad werd Jezus geboren?",
                antwoorden: ["Nazaret", "Betlehem", "Jeruzalem", "Kafarnaüm"],
                correct: "Betlehem",
                bijbelplaats: "Matteüs 2:1"
            },
            {
                vraag: "Hoeveel apostelen koos Jezus uit om Hem te volgen?",
                antwoorden: ["7", "10", "12", "40"],
                correct: "12",
                bijbelplaats: "Matteüs 10:1-4"
            },
            {
                vraag: "Wie doopte Jezus in de rivier de Jordaan?",
                antwoorden: ["Petrus", "Zijn vader en moeder", "Johannes de Doper", "Paulus"],
                correct: "Johannes de Doper",
                bijbelplaats: "Matteüs 3:13-17"
            },
            {
                vraag: "Wat was het beroep van Matteüs voordat hij Jezus volgde?",
                antwoorden: ["Visser", "Timmerman", "Belastingontvanger", "Herder"],
                correct: "Belastingontvanger",
                bijbelplaats: "Matteüs 9:9"
            },
            {
                vraag: "Hoe heet het gebed dat Jezus Zijn leerlingen leerde bidden?",
                antwoorden: ["Het Onzevader", "Het Weesgegroet", "De Geloofsbelijdenis", "Het Avondgebed"],
                correct: "Het Onzevader",
                bijbelplaats: "Matteüs 6:9-13"
            },
            {
                vraag: "Wie kwamen er na de geboorte van Jezus naar Hem op zoek, geleid door een ster?",
                antwoorden: ["Herders", "Wijzen uit het oosten", "Engelen", "Priesters uit de grote tempel"],
                correct: "Wijzen uit het oosten",
                bijbelplaats: "Matteüs 2:1-2"
            },
            {
                vraag: "Wat deed Jezus toen er een storm op het meer was en de leerlingen bang werden?",
                antwoorden: ["Hij ging gewoon weer verder slapen toen ze Hem wakker maakten", "Hij sprak een woord, en de storm hield op", "Hij stapte uit de boot en liep over het water naar de overkant", "Hij nam zelf het roer over"],
                correct: "Hij sprak een woord, en de storm hield op",
                bijbelplaats: "Matteüs 8:23-27",
                uitleg: "Toen de leerlingen Jezus wakker maakten, vroeg Hij waarom ze zo bang waren, en Hij noemde hen kleingelovig: mensen met maar weinig vertrouwen. Daarmee zegt Jezus niet dat bang zijn verkeerd is. Iedereen wordt weleens bang, zeker in een storm op het water. Het ging Hem om iets anders: ze waren even vergeten dat Hij zelf bij hen in de boot zat. Hij wilde dat ze op Hem leerden vertrouwen, juist als het spannend wordt."
            },
            {
                vraag: "Wat gebeurde er toen Jezus gedoopt werd?",
                antwoorden: ["Er kwam een storm op", "De hemel ging open en de Geest van God daalde als een duif op Hem neer", "Er verscheen een grote regenboog aan de hemel", "Er klonk een bazuin"],
                correct: "De hemel ging open en de Geest van God daalde als een duif op Hem neer",
                bijbelplaats: "Matteüs 3:16"
            },
            {
                vraag: "Hoeveel dagen vastte Jezus in de woestijn voordat Hij op de proef werd gesteld?",
                antwoorden: ["7 dagen", "12 dagen", "40 dagen", "100 dagen"],
                correct: "40 dagen",
                bijbelplaats: "Matteüs 4:1-2"
            },
            {
                vraag: "Welke leerling liep een stukje over het water naar Jezus toe, maar begon te zinken toen hij bang werd?",
                antwoorden: ["Johannes", "Petrus", "Andreas", "Jakobus"],
                correct: "Petrus",
                bijbelplaats: "Matteüs 14:28-31"
            },
            {
                vraag: "Welke leerling verraadde Jezus voor dertig zilverstukken?",
                antwoorden: ["Petrus", "Tomas", "Judas Iskariot", "Filippus"],
                correct: "Judas Iskariot",
                bijbelplaats: "Matteüs 26:14-16"
            },
            {
                vraag: "Wat antwoordde Jezus toen Hem werd gevraagd wat het grootste gebod is?",
                antwoorden: ["Heb God lief, en je naaste als jezelf", "Breng elke dag trouw een offer in de tempel", "Eer je vader en moeder", "Houd de sabbat heilig"],
                correct: "Heb God lief, en je naaste als jezelf",
                bijbelplaats: "Matteüs 22:37-39"
            },
            {
                vraag: "Onze jaartelling — zoals het jaar 2000 \"na Christus\" — telt vanaf de geboorte van wie?",
                antwoorden: ["Jezus", "Mozes", "Abraham", "Koning David"],
                correct: "Jezus",
                bijbelplaats: "Matteüs 2:1",
                uitleg: "Onze jaartelling is bedóéld om vanaf de geboorte van Jezus te tellen. Die is pas veel later bedacht, door een monnik die Dionysius heette, in het jaar 525. Het exacte geboortejaar klopt net niet: Jezus werd een paar jaar eerder geboren, toen koning Herodes nog leefde. Maar we tellen onze jaren nog altijd vanaf Zíjn geboorte."
            },
            {
                vraag: "Wat waren Petrus en Andreas van beroep voordat ze Jezus volgden?",
                antwoorden: ["Vissers", "Boeren", "Soldaten", "Bakkers"],
                correct: "Vissers",
                bijbelplaats: "Matteüs 4:18-20",
                uitleg: "Jezus zei tegen Petrus en Andreas: \"Kom, volg Mij, dan zal Ik jullie vissers van mensen maken.\" Ze lieten meteen hun netten achter en gingen mee."
            },
            {
                vraag: "Wat zei Jezus toen Zijn leerlingen de kinderen bij Hem wilden weghouden?",
                antwoorden: ["Laat de kinderen bij Mij komen", "Kom morgen maar terug", "Kinderen moeten stil zijn", "Ga maar naar huis"],
                correct: "Laat de kinderen bij Mij komen",
                bijbelplaats: "Matteüs 19:13-14"
            },
            {
                vraag: "Jezus vertelde over een verstandige man die zijn huis bouwde zodat het in de storm bleef staan. Waarop bouwde hij?",
                antwoorden: ["Op de rots", "Op het zand", "Op het water", "Op harde kleigrond"],
                correct: "Op de rots",
                bijbelplaats: "Matteüs 7:24-27",
                uitleg: "De man die op zand bouwde, zag zijn huis instorten toen de storm kwam. Wie op de rots bouwt, staat stevig — Jezus bedoelde: zo is het als je naar Zijn woorden luistert én ze ook doet."
            },
            {
                vraag: "Jezus vergeleek het koninkrijk van de hemel met een heel klein zaadje dat uitgroeit tot een grote plant. Welk zaadje noemde Hij?",
                antwoorden: ["Een mosterdzaadje", "Een appelpit", "Een graankorrel", "Een druivenpit"],
                correct: "Een mosterdzaadje",
                bijbelplaats: "Matteüs 13:31-32"
            },
            {
                vraag: "Jezus vertelt over een herder met honderd schapen. Eén schaap raakt kwijt. Wat doet de herder dan?",
                antwoorden: ["Hij laat de negenennegentig achter om dat ene te zoeken", "Hij vergeet dat ene schaap en telt gewoon rustig verder", "Hij koopt een nieuw schaap", "Hij wacht tot het vanzelf terugkomt"],
                correct: "Hij laat de negenennegentig achter om dat ene te zoeken",
                bijbelplaats: "Matteüs 18:12-14",
                uitleg: "Jezus liet zien dat God ieder mens belangrijk vindt — juist ook die ene die verdwaald is geraakt."
            },
            {
                vraag: "Wat vertelde de engel aan de vrouwen die op de paasmorgen bij het graf van Jezus kwamen?",
                antwoorden: ["Wacht hier tot Hij terugkomt", "Hij is opgestaan, Hij is hier niet", "Hij slaapt, kom later terug", "Rol de steen weer voor het graf"],
                correct: "Hij is opgestaan, Hij is hier niet",
                bijbelplaats: "Matteüs 28:5-6"
            },
            {
                vraag: "Jezus gaf een regel over hoe je met anderen omgaat, die later de gouden regel is gaan heten. Hoe luidt die regel?",
                antwoorden: ["Behandel anderen zoals je zelf behandeld wilt worden", "Doe altijd wat de meesten doen", "Help alleen je beste vrienden", "Behandel anderen precies zoals zij jou behandeld hebben"],
                correct: "Behandel anderen zoals je zelf behandeld wilt worden",
                bijbelplaats: "Matteüs 7:12"
            },
            {
                vraag: "Jezus zei dat Zijn volgelingen als een bepaald ingrediënt zijn — iets wat eten smaak geeft en bewaart. Met welk ingrediënt vergeleek Hij hen?",
                antwoorden: ["Zout", "Suiker", "Peper", "Meel"],
                correct: "Zout",
                bijbelplaats: "Matteüs 5:13"
            },
            {
                vraag: "Jezus zei tegen Zijn volgelingen: \"Jullie zijn het ___ van de wereld.\" Wat zei Hij dat ze waren?",
                antwoorden: ["het licht", "het vuur", "de wind", "het water"],
                correct: "het licht",
                bijbelplaats: "Matteüs 5:14"
            },
            {
                vraag: "Jezus zei tegen de vissers dat ze voortaan \"vissers van mensen\" zouden zijn. Wat bedoelde Hij daarmee?",
                antwoorden: ["Dat ze een grotere boot nodig hadden", "Dat ze mensen bij God zouden brengen", "Dat ze leraren op een school zouden worden", "Dat ze reddingszwemmers zouden worden"],
                correct: "Dat ze mensen bij God zouden brengen",
                bijbelplaats: "Matteüs 4:19"
            },
            {
                vraag: "Matteüs zat bij het tolhuis toen Jezus hem riep. Wat deed een tollenaar?",
                antwoorden: ["Hij inde geld voor de heersers en vroeg vaak meer dan mocht", "Hij bewaakte de stadspoort en controleerde wie er binnenkwam", "Hij hield de administratie bij van de tempel in Jeruzalem", "Hij verkocht offerdieren aan de mensen die naar de tempel gingen"],
                correct: "Hij inde geld voor de heersers en vroeg vaak meer dan mocht",
                bijbelplaats: "Matteüs 9:9 · Lucas 3:12-13; 19:8",
                uitleg: "Een tollenaar kocht vaak het recht om tol en belasting te innen. Hij betaalde de heerser een vast bedrag en mocht houden wat hij daarboven binnenhaalde. Veel tollenaars vroegen daarom meer dan eerlijk was, en dat maakte ze niet geliefd. In Kafarnaüm, waar Matteüs zat, werd de tol geïnd voor Herodes Antipas, de tetrarch van Galilea. In Jericho, waar Zacheüs tollenaar was, werd geïnd voor het Romeinse bestuur, want Judea werd toen rechtstreeks door de Romeinen bestuurd."
            }
        ],
        advanced: [
            {
                vraag: "Wie was de Romeinse landvoogd die uiteindelijk besliste over de kruisiging van Jezus?",
                antwoorden: ["Herodes", "Pontius Pilatus", "Kajafas", "Augustus"],
                correct: "Pontius Pilatus",
                bijbelplaats: "Matteüs 27:11-26"
            },
            {
                vraag: "In de gelijkenis van de zaaier valt het zaad op verschillende plekken. Welke plek noemde Jezus níet?",
                antwoorden: ["Op het pad", "Op de rotsbodem", "Tussen de distels", "Langs de oever van het meer"],
                correct: "Langs de oever van het meer",
                bijbelplaats: "Matteüs 13:3-8"
            },
            {
                vraag: "Wat gebeurde er op het moment dat Jezus aan het kruis stierf?",
                antwoorden: ["Er kwamen allemaal duiven aangevlogen", "Het voorhangsel van de tempel scheurde en de aarde beefde", "Alle lampen in de tempel gingen tegelijk uit", "De klokken van de tempel begonnen te luiden"],
                correct: "Het voorhangsel van de tempel scheurde en de aarde beefde",
                bijbelplaats: "Matteüs 27:50-51"
            },
            {
                vraag: "In de Bijbel staat dat Petrus Jezus \"verloochende\". Wat betekent dat?",
                antwoorden: ["Dat hij zei dat hij Jezus niet kende", "Dat hij Jezus verraden had voor geld", "Dat hij slecht over Jezus sprak", "Dat hij niet meer met Jezus mee wilde"],
                correct: "Dat hij zei dat hij Jezus niet kende",
                bijbelplaats: "Matteüs 26:69-75"
            },
            {
                vraag: "Wat deed Petrus toen hij de haan hoorde kraaien?",
                antwoorden: ["Hij ging naar buiten en huilde bitter", "Hij rende terug naar Galilea", "Hij ontkende dat hij dat gedaan had", "Hij zocht Jezus op om sorry te zeggen"],
                correct: "Hij ging naar buiten en huilde bitter",
                bijbelplaats: "Matteüs 26:75"
            },
            {
                vraag: "In de gelijkenis van de talenten: wat deed de dienaar die maar één talent had gekregen?",
                antwoorden: ["Hij ging ermee handelen en verdiende er nog een talent bij", "Hij begroef het in de grond", "Hij gaf het weg aan de armen in zijn dorp", "Hij ging ermee gokken en verloor alles"],
                correct: "Hij begroef het in de grond",
                bijbelplaats: "Matteüs 25:14-30"
            },
            {
                vraag: "Wat zei Jezus dat je moet doen als iemand je op de ene wang slaat?",
                antwoorden: ["Terugslaan", "De andere wang ook toekeren", "Weglopen", "De ander meteen bij de rechter aanklagen"],
                correct: "De andere wang ook toekeren",
                bijbelplaats: "Matteüs 5:39"
            },
            {
                vraag: "Een engel waarschuwde Jozef in een droom dat koning Herodes het kind Jezus zocht. Wat moest Jozef doen?",
                antwoorden: ["Met Maria en het kind naar Egypte vluchten", "Het kind in het geheim bij familie in Nazaret verbergen", "Zo snel mogelijk naar koning Herodes gaan", "Met het gezin de bergen bij Betlehem in trekken"],
                correct: "Met Maria en het kind naar Egypte vluchten",
                bijbelplaats: "Matteüs 2:13"
            },
            {
                vraag: "Wat was de laatste opdracht die Jezus aan Zijn leerlingen gaf, ook wel het zendingsbevel genoemd?",
                antwoorden: ["Bouw in Jeruzalem een nieuwe, grote tempel", "Maak alle volken tot leerlingen en doop hen", "Niets, Hij nam gewoon afscheid", "Schrijf alles wat Ik gedaan heb op in een boek"],
                correct: "Maak alle volken tot leerlingen en doop hen",
                bijbelplaats: "Matteüs 28:18-20"
            },
            {
                vraag: "Welke drie geschenken brachten de wijzen uit het oosten aan het kind Jezus?",
                antwoorden: ["Goud, wierook en mirre", "Brood, wijn en olie", "Goud, zilver en koper", "Water, zout en graan"],
                correct: "Goud, wierook en mirre",
                bijbelplaats: "Matteüs 2:11"
            },
            {
                vraag: "Wat at Johannes de Doper in de woestijn?",
                antwoorden: ["Brood en vis", "Sprinkhanen en wilde honing", "Vijgen en dadels", "Niets, hij vastte altijd"],
                correct: "Sprinkhanen en wilde honing",
                bijbelplaats: "Matteüs 3:4"
            },
            {
                vraag: 'Wat wordt in de Bijbel bedoeld met "de Wet"?',
                antwoorden: ["De regels die God via Mozes aan Israël gaf, zoals de Tien Geboden", "De regels die de farizeeën er in de loop van de tijd bij bedacht hadden", "De wetten die de Romeinse keizer aan het hele rijk oplegde", "Regels opgesteld door de tempelwachters"],
                correct: "De regels die God via Mozes aan Israël gaf, zoals de Tien Geboden",
                bijbelplaats: "Matteüs 5:17"
            },
            {
                vraag: 'Wat betekende het woord "heiden" in de Bijbel?',
                antwoorden: ["Iemand die niet bij het Joodse volk hoorde", "Een koning die slecht regeerde over zijn volk", "Iemand zonder huis, die van plaats naar plaats trok", "Een gewone Jood, iemand zonder openbare religieuze functie"],
                correct: "Iemand die niet bij het Joodse volk hoorde",
                bijbelplaats: "Matteüs 10:5"
            },
            {
                vraag: "Jezus riep Zijn eerste leerlingen bij het meer. Wat deden ze toen Hij zei: \"Volg Mij\"?",
                antwoorden: ["Ze vroegen eerst of ze hun boot mochten verkopen", "Ze lieten meteen hun netten achter en gingen mee", "Ze gingen eerst afscheid nemen van hun familie", "Ze zeiden dat ze de volgende dag zouden komen"],
                correct: "Ze lieten meteen hun netten achter en gingen mee",
                bijbelplaats: "Matteüs 4:18-22"
            },
            {
                vraag: "Jozef van Arimatea gaf zijn eigen nieuwe graf aan Jezus. Waarom was dat zo bijzonder?",
                antwoorden: ["Omdat zo'n graf bedoeld was voor de eigen familie, generatie na generatie", "Omdat het naast het graf van koning David lag", "Omdat er al een profeet in begraven lag", "Omdat hij het van de Romeinen had gekregen"],
                correct: "Omdat zo'n graf bedoeld was voor de eigen familie, generatie na generatie",
                bijbelplaats: "Matteüs 27:57-60",
                uitleg: "Een graf als dat van Jozef was geen kuil in de grond maar een kamer, uitgehakt in de zachte kalksteen rond Jeruzalem. Zulke graven hadden vooral rijkere families. Binnen liepen stenen banken langs de wanden, en de ingang werd afgesloten met een zware steen. Zo'n graf was bedoeld voor een familie en werd van generatie op generatie gebruikt. Juist daarom valt op wat Matteüs vertelt: Jozef van Arimatea legde Jezus in zijn eigen nieuwe graf, terwijl Jezus niet tot zijn familie hoorde."
            },
            {
                vraag: "Pilatus wordt \"stadhouder\" of \"landvoogd\" genoemd. Wat was zijn taak?",
                antwoorden: ["Hij bestuurde Judea namens Rome en was er de hoogste rechter", "Hij was de burgemeester van Jeruzalem en hield toezicht op de markten", "Hij was de opperpriester van de Romeinse tempel", "Hij inde de belasting voor de keizer in Rome"],
                correct: "Hij bestuurde Judea namens Rome en was er de hoogste rechter",
                bijbelplaats: "Matteüs 27:2 · Johannes 18:31",
                uitleg: "Judea was een klein maar onrustig gebied en werd bestuurd door een prefect: een Romeinse ambtenaar met een eigen legereenheid. Pilatus woonde niet in Jeruzalem maar in Caesarea aan zee. Tijdens de grote feesten kwam hij naar de stad, want dan waren er enorme aantallen pelgrims en was de kans op onrust het grootst.\n\nHij had een bevoegdheid die de Joodse leiders niet hadden: zij mochten zelf niemand ter dood brengen (Johannes 18:31). Precies daarom moest Jezus na het verhoor door de Hoge Raad alsnog bij hem komen."
            },
            {
                vraag: "Jezus zegt: een stad op een berg kan niet verborgen blijven. Waarom bouwde men steden op een heuvel?",
                antwoorden: ["Om vijanden al van ver te zien aankomen en je makkelijker te verdedigen", "Omdat het daar koeler was in de zomer", "Omdat er boven op de heuvels in de winter sneeuw lag waar de kinderen konden spelen", "Omdat er op de heuvels meer water te vinden was"],
                correct: "Om vijanden al van ver te zien aankomen en je makkelijker te verdedigen",
                bijbelplaats: "Matteüs 5:14",
                uitleg: "Veel oude steden in Israël lagen op een heuvel. Dat was geen kwestie van uitzicht maar van overleven: een vijand moest omhoog vechten, en jij zag hem al van ver aankomen. De muren stonden op de rand, zodat de helling zelf al een deel van de verdediging was. Water haalde men uit een bron beneden, soms via een tunnel die van binnenuit was uitgehakt.\n\nEn omdat die steden hoog en licht van kleur waren, waren ze bij helder weer van kilometers ver te zien. Precies dat gebruikt Jezus als beeld."
            },
            {
                vraag: "Jezus zegt: laat geen bazuin voor je uit blazen als je een aalmoes geeft. Wat is een aalmoes?",
                antwoorden: ["Een gift aan iemand die arm is", "Een offer dat je in de tempel bracht", "Een belasting die je aan de Romeinen betaalde", "Een geschenk dat je aan een gast meegaf"],
                correct: "Een gift aan iemand die arm is",
                bijbelplaats: "Matteüs 6:2"
            },
            {
                vraag: "Aan Petrus wordt gevraagd of Jezus de tempelbelasting betaalt. Waar was dat geld voor?",
                antwoorden: ["Voor de offers en de dienst in de tempel, opgebracht door de Joden zelf", "Voor het leger van de Romeinen dat in Judea gelegerd was", "Voor de armen die bij de tempelpoort zaten", "Voor de reiskosten van de priesters"],
                correct: "Voor de offers en de dienst in de tempel, opgebracht door de Joden zelf",
                bijbelplaats: "Matteüs 17:24 · Exodus 30:13-16",
                uitleg: "Joodse mannen van twintig jaar en ouder betaalden één keer per jaar een halve sikkel voor de tempel. Van dat geld werden vooral de dagelijkse offers betaald, de wierook en de broden die in het heiligdom lagen. Wat overbleef, ging onder meer naar het onderhoud van het gebouw. Het was dus geen belasting voor de Romeinen, maar geld dat de Joden zelf bijeenbrachten voor hun eigen tempel."
            },
            {
                vraag: "In de gelijkenis van de arbeiders in de wijngaard huurt de eigenaar nog arbeiders in \"op het elfde uur\". Wat betekent dat?",
                antwoorden: ["Een uur voor het einde van de werkdag", "Om elf uur 's ochtends, halverwege de dag", "De elfde dag van de maand", "Het elfde uur na middernacht"],
                correct: "Een uur voor het einde van de werkdag",
                bijbelplaats: "Matteüs 20:6-9"
            },
            {
                vraag: "De eigenaar van de wijngaard vond mannen werkloos op het marktplein staan. Waarom stonden zij daar?",
                antwoorden: ["Daar wachtten dagloners tot iemand hen voor die dag inhuurde", "Daar werd de belasting geïnd en moesten zij hun beurt afwachten", "Daar deelden de rijken elke ochtend brood uit", "Daar kwamen zij samen om te bidden voor werk"],
                correct: "Daar wachtten dagloners tot iemand hen voor die dag inhuurde",
                bijbelplaats: "Matteüs 20:3"
            },
            {
                vraag: 'De zaligsprekingen zijn uitspraken van Jezus die allemaal beginnen met "Gelukkig…" of "Zalig…". Tijdens welke beroemde toespraak sprak Hij ze uit?',
                antwoorden: ["De Bergrede", "De Woestijnpreek", "De Tempelrede", "De Zeepreek"],
                correct: "De Bergrede",
                bijbelplaats: "Matteüs 5:3-12"
            }
        ],
        expert: [
            {
                vraag: "Wie verschenen er naast Jezus toen Hij op de berg van gedaante veranderde?",
                antwoorden: ["Mozes en Abraham", "Mozes en Elia", "Twee aartsengelen", "Elia en Abraham"],
                correct: "Mozes en Elia",
                bijbelplaats: "Matteüs 17:3"
            },
            {
                vraag: "Wat vroeg de moeder van Jakobus en Johannes aan Jezus voor haar zonen?",
                antwoorden: ["Of ze wat meer mochten uitrusten, want ze was bang dat haar zonen te vermoeid waren", "Of ze links en rechts van Hem mochten zitten in Zijn koninkrijk", "Of ze naar huis mochten", "Of ze meer brood kregen"],
                correct: "Of ze links en rechts van Hem mochten zitten in Zijn koninkrijk",
                bijbelplaats: "Matteüs 20:20-21"
            },
            {
                vraag: "Het Laatste Avondmaal was de maaltijd van een Joods feest. Welk feest was dat?",
                antwoorden: ["Het Loofhuttenfeest", "Pesach, het Joodse paasfeest", "Het Wekenfeest", "De wekelijkse sabbat"],
                correct: "Pesach, het Joodse paasfeest",
                bijbelplaats: "Matteüs 26:17"
            },
            {
                vraag: "Waarmee begint het evangelie van Matteüs?",
                antwoorden: ["Met een geslachtsregister vanaf Abraham", "Met een verhaal over de schepping", "Met de aankondiging van de engel aan Maria", "Met een lofzang op God, zoals in de Psalmen"],
                correct: "Met een geslachtsregister vanaf Abraham",
                bijbelplaats: "Matteüs 1:1-17"
            },
            {
                vraag: "Het geslachtsregister van Matteüs is verdeeld in drie groepen. Hoeveel generaties telt elke groep?",
                antwoorden: ["7", "10", "14", "21"],
                correct: "14",
                bijbelplaats: "Matteüs 1:17"
            },
            {
                vraag: "Matteüs haalt een profeet aan: \"De maagd zal zwanger zijn en een zoon baren, en men zal Hem de naam Immanuël geven.\" Welke profeet was dat?",
                antwoorden: ["Jesaja", "Jeremia", "Daniël", "Maleachi"],
                correct: "Jesaja",
                bijbelplaats: "Matteüs 1:22-23 · Jesaja 7:14"
            },
            {
                vraag: "Wat betekent de naam Immanuël, die in Matteüs wordt uitgelegd?",
                antwoorden: ["God hoort", "God met ons", "Wie is als God", "God is mijn kracht"],
                correct: "God met ons",
                bijbelplaats: "Matteüs 1:23"
            },
            {
                vraag: "Na Petrus en Andreas riep Jezus nog twee broers, die met hun vader Zebedeüs in de boot hun netten herstelden. Wie waren dat?",
                antwoorden: ["Jakobus en Johannes", "Barnabas en Marcus", "Filippus en Bartolomeüs", "Tomas en Matteüs"],
                correct: "Jakobus en Johannes",
                bijbelplaats: "Matteüs 4:21-22"
            },
            {
                vraag: "Hoe groot was de schuld van de dienaar in de gelijkenis van de onbarmhartige dienaar?",
                antwoorden: ["Honderd denarie", "Duizend talenten", "Tienduizend talenten", "Honderd talenten"],
                correct: "Tienduizend talenten",
                bijbelplaats: "Matteüs 18:24"
            },
            {
                vraag: "Op welk moment van de nacht kwam Jezus over het water naar de leerlingen toe?",
                antwoorden: ["Vlak na het invallen van de duisternis, aan het begin van de avond", "Tijdens de vierde nachtwaak, aan het einde van de nacht", "Rond middernacht, precies midden in de nacht", "Toen de leerlingen net waren weggevaren en de storm nog moest beginnen"],
                correct: "Tijdens de vierde nachtwaak, aan het einde van de nacht",
                bijbelplaats: "Matteüs 14:25 · Johannes 6:4",
                uitleg: "In Jezus' tijd verdeelden de Romeinen de nacht in vier \"nachtwaken\". Zo wisten de wachters wanneer ze elkaar moesten aflossen. De nacht liep van zonsondergang tot zonsopgang en werd in vier gelijke stukken verdeeld — in de winter waren die stukken dus wat langer dan in de zomer.\n\nDit verhaal speelt in het voorjaar, kort voor het Pesachfeest (Johannes 6:4). Dan zijn dag en nacht ongeveer even lang. De eerste nachtwaak liep dan van zo'n 18.00 tot 21.00 uur, de tweede tot middernacht, de derde tot 3.00 uur en de vierde van 3.00 tot 6.00 uur.\n\nJezus kwam dus in de vierde nachtwaak over het water lopen: in het laatste deel van de nacht, ergens tussen drie en zes uur."
            },
            {
                vraag: "Een denarie was een Romeinse zilveren munt. Hoeveel was die ongeveer waard?",
                antwoorden: ["Het loon voor één dag werk", "Het loon voor één uur", "Het loon voor één jaar", "Een paar cent: het was de kleinste munt"],
                correct: "Het loon voor één dag werk",
                bijbelplaats: "Matteüs 20:2"
            },
            {
                vraag: "Ongeveer hoeveel daglonen was één talent waard?",
                antwoorden: ["Ongeveer 10 daglonen", "Ongeveer 100 daglonen", "Ongeveer 6000 daglonen", "Ongeveer 1000 daglonen"],
                correct: "Ongeveer 6000 daglonen",
                bijbelplaats: "Matteüs 25:15"
            },
            {
                vraag: "In de gelijkenis van het zuurdesem mengt een vrouw zuurdesem door \"drie maten\" (sata) meel. Wat valt op aan die hoeveelheid?",
                antwoorden: ["Het was een heel grote hoeveelheid, genoeg om voor heel veel mensen brood te bakken", "Het was ongeveer de hoeveelheid meel voor het brood dat een gewoon gezin in één dag opat", "Het was precies genoeg voor één broodje", "Het was te weinig om brood van te bakken"],
                correct: "Het was een heel grote hoeveelheid, genoeg om voor heel veel mensen brood te bakken",
                bijbelplaats: "Matteüs 13:33"
            },
            {
                vraag: "Jozef was op aarde de vader van Jezus. Wie noemt Matteüs als de vader van Jozef?",
                antwoorden: ["Jakob", "Mattan", "Eleazar", "Achim"],
                correct: "Jakob",
                bijbelplaats: "Matteüs 1:6, 16 · Lucas 3:23, 31, 38 · Romeinen 1:3",
                uitleg: "Jakob! In het evangelie van Matteüs staat: \"Jakob was de vader van Jozef.\" En Jozef was de man van Maria. Jozef was niet de biologische vader van Jezus, maar door God uitgekozen om Zijn vader op aarde te zijn.\n\nVoor de eerste christenen was het belangrijk dat Jezus een nakomeling van koning David was. Dat was Hij op twee manieren. Via Jozef, Zijn vader op aarde, had Hij recht op de troon van David: de koninklijke afstamming. En Paulus schrijft dat Jezus ook als mens uit de familie van David kwam: de biologische afstamming (Romeinen 1:3).\n\nMatteüs en Lucas geven allebei een stamboom, maar die lopen anders. Matteüs begint bij Abraham en volgt de lijn van de koningen, via Salomo, de zoon van David. Lucas begint bij Jezus en gaat terug in de tijd, via Natan, een andere zoon van David, helemaal tot Adam. Bij Lucas heet de vader van Jozef dan ook Eli. Hoe de twee stambomen precies bij elkaar passen, weten we niet zeker."
            },
            {
                vraag: "Jezus verwees naar een profeet die drie dagen in een grote vis zat, als beeld van Zijn eigen dood en opstanding. Over welke profeet ging het?",
                antwoorden: ["Jona", "Elia", "Jesaja", "Daniël"],
                correct: "Jona",
                bijbelplaats: "Matteüs 12:39-40"
            },
            {
                vraag: "Het \"negende uur\" was het uur waarop Jezus stierf. Hoe laat was dat ongeveer, en wat gebeurde er in de tempel op dat uur?",
                antwoorden: [
                    "Ongeveer drie uur 's middags — ook het vaste uur waarop men naar de tempel ging om te bidden",
                    "Ongeveer negen uur 's ochtends — het uur waarop de tempelpoorten opengingen",
                    "Precies om middernacht — het uur waarop de tempelwachters van dienst wisselden",
                    "Bij zonsopgang — het uur van het ochtendoffer"
                ],
                correct: "Ongeveer drie uur 's middags — ook het vaste uur waarop men naar de tempel ging om te bidden",
                bijbelplaats: "Matteüs 27:46-50 · Handelingen 3:1",
                uitleg: "Het \"negende uur\" is ongeveer drie uur 's middags. Op dat uur stierf Jezus aan het kruis. Het was ook een vast gebedsuur: in het boek Handelingen lezen we dat Petrus en Johannes \"op het negende uur, het uur van het gebed\" naar de tempel gingen (Handelingen 3:1)."
            },
            {
                vraag: "Met hoeveel broden en vissen gaf Jezus vijfduizend mannen te eten?",
                antwoorden: ["Vijf broden en twee vissen", "Twee broden en vijf vissen", "Tien broden en tien vissen", "Eén brood en één vis"],
                correct: "Vijf broden en twee vissen",
                bijbelplaats: "Matteüs 14:13-21"
            },
            {
                vraag: "Jezus vraagt: wie van jullie kan door zich zorgen te maken één el aan zijn leven toevoegen? Een el was een maat die men aan het eigen lichaam afmat. Hoe lang was een el ongeveer?",
                antwoorden: ["Zo lang als je voet, ongeveer 30 cm", "Van je elleboog tot je vingertoppen, ongeveer 45 cm", "Van je schouder tot je pols, ongeveer 60 cm", "Zo breed als je hand, ongeveer 8 cm"],
                correct: "Van je elleboog tot je vingertoppen, ongeveer 45 cm",
                bijbelplaats: "Matteüs 6:27"
            },
            {
                vraag: "Jezus zei: dwingt iemand je één mijl mee te gaan, ga er dan twee. Hoe lang was een Romeinse mijl ongeveer?",
                antwoorden: ["Honderd meter", "Anderhalve kilometer", "Een halve kilometer", "Tien kilometer"],
                correct: "Anderhalve kilometer",
                bijbelplaats: "Matteüs 5:41"
            },
            {
                vraag: "Jezus zei dat je een lamp niet onder een korenmaat zet, maar op een standaard. Wat was een korenmaat?",
                antwoorden: ["Een mand om vissen mee te vangen", "Een maatbak om graan af te meten", "Een zak waarin je graan naar de markt droeg", "Een lengtemaat waarmee men akkers afmat"],
                correct: "Een maatbak om graan af te meten",
                bijbelplaats: "Matteüs 5:15",
                uitleg: "Een korenmaat was een maatbak om graan af te meten, zo'n negen liter groot. Jezus bedoelde: je steekt een lamp niet aan om hem daarna te bedekken — je zet hem juist hoog, zodat iedereen het licht ziet."
            },
            {
                vraag: "Hoe lang moest een gewone arbeider ongeveer werken om één talent te verdienen?",
                antwoorden: ["Ongeveer 4,5 jaar", "Vijftien tot twintig jaar", "Een paar maanden", "Ongeveer een jaar"],
                correct: "Vijftien tot twintig jaar",
                bijbelplaats: "Matteüs 25:14-30"
            },
            {
                vraag: "Judas kreeg dertig zilverstukken. Wat was zo'n zilverstuk ongeveer waard?",
                antwoorden: ["Als het sikkels waren: ongeveer vier daglonen, dus dertig stuks waren zo'n vier maanden loon", "Ongeveer één dagloon, net als een denarie", "Precies één jaarloon per stuk", "Het was geen echt geld, maar een tempelmunt zonder waarde"],
                correct: "Als het sikkels waren: ongeveer vier daglonen, dus dertig stuks waren zo'n vier maanden loon",
                bijbelplaats: "Matteüs 26:15; 27:9-10 · Zacharia 11:12-13",
                uitleg: "Matteüs noemt dertig zilverstukken, maar zegt niet welke munt het was. Meestal denkt men aan de sikkel, de munt waarmee ook de tempelbelasting werd betaald. Eén sikkel was ongeveer vier daglonen waard, dus dertig sikkels kwamen neer op vier maanden loon voor een gewone arbeider. Veel geld, maar geen fortuin.\n\nHet bedrag is niet toevallig: Matteüs vertelt zelf dat hiermee een oude profetie in vervulling ging (Matteüs 27:9-10). Hij noemt daarbij de profeet Jeremia, maar de woorden lijken het meest op die van Zacharia. Daar krijgt een herder precies dertig zilverstukken als loon, en dat geld wordt in de tempel voor de pottenbakker neergegooid (Zacharia 11:12-13)."
            },
            {
                vraag: "Johannes de Doper zegt over degene die na hem komt: Hij heeft de wan in Zijn hand. Wat voor werktuig wordt hier met \"wan\" bedoeld?",
                antwoorden: ["Een schep om graan op te gooien, zodat de wind het kaf wegblaast", "Een grove zeef waarmee steentjes uit het gemalen meel werden gehaald", "Een zware houten hamer om de korenschoven mee los te kloppen", "Een lange stok met een punt, om de ossen over de dorsvloer te drijven"],
                correct: "Een schep om graan op te gooien, zodat de wind het kaf wegblaast",
                bijbelplaats: "Matteüs 3:12"
            },
            {
                vraag: "Jezus zegt: neem Mijn juk op je, want Mijn juk is zacht. Wat is een juk?",
                antwoorden: ["Een houten balk over de nek van twee dieren die samen trekken", "Een dikke wollen mantel die herders 's nachts omsloegen", "Een leren riem om een zware last mee op je rug te binden", "Een grote steen waarmee de ingang van een put werd afgesloten"],
                correct: "Een houten balk over de nek van twee dieren die samen trekken",
                bijbelplaats: "Matteüs 11:29-30"
            },
            {
                vraag: "Matteüs vertelt over de sadduceeën en zegt er meteen bij wat hen bijzonder maakte. Wat geloofden zij niet?",
                antwoorden: ["Dat de doden zullen opstaan", "Dat de sabbat gehouden moest worden", "Dat God de wereld heeft gemaakt", "Dat Mozes de wet heeft ontvangen"],
                correct: "Dat de doden zullen opstaan",
                bijbelplaats: "Matteüs 22:23"
            },
            {
                vraag: "De wijzen uit het oosten brachten goud, wierook en mirre. Wat is mirre?",
                antwoorden: ["Een kostbare hars die ook bij een begrafenis werd gebruikt", "Een dieprode verfstof waarmee mantels van koningen werden geverfd", "Een gouden schaal waarin men wierook liet branden", "Een zoete siroop van dadels die men bij feesten dronk"],
                correct: "Een kostbare hars die ook bij een begrafenis werd gebruikt",
                bijbelplaats: "Matteüs 2:11 · Johannes 19:39-40"
            },
            {
                vraag: "Jezus verwijt sommige leiders dat ze hun gebedsriemen extra breed maken. Wat waren gebedsriemen?",
                antwoorden: ["Doosjes met bijbelteksten erin, die met riempjes op arm en voorhoofd werden gebonden", "Sjerpen die je om je middel bond als teken dat je aan het bidden was", "Touwen waarmee de rollen in de synagoge werden dichtgebonden", "Leren riemen waarmee de deuren van de synagoge werden vergrendeld"],
                correct: "Doosjes met bijbelteksten erin, die met riempjes op arm en voorhoofd werden gebonden",
                bijbelplaats: "Matteüs 23:5"
            },
            {
                vraag: "Jezus zegt dat zout weggegooid wordt als het zijn kracht verliest. Hoe kan zout zijn smaak verliezen?",
                antwoorden: ["Het zout uit de Dode Zee zat vol andere mineralen; in vocht spoelde het zoute deel eruit en bleef er smakeloos gruis over", "Zout wordt oud en verliest dan vanzelf zijn smaak", "Zout dat je te lang bewaart verandert in zand", "Zout verliest zijn smaak als er licht op valt"],
                correct: "Het zout uit de Dode Zee zat vol andere mineralen; in vocht spoelde het zoute deel eruit en bleef er smakeloos gruis over",
                bijbelplaats: "Matteüs 5:13 · Lucas 14:34-35",
                uitleg: "Veel zout kwam in brokken van de oever van de Dode Zee. Daar zitten naast echt zout ook gips en kalk in. Echt zout lost sneller op dan die andere stoffen. Lag zo'n brok lang in een vochtige voorraadkamer, dan trok het zout eruit en bleef er korrelig gruis over dat nergens meer naar smaakte.\n\nEen beetje goed zout werd soms op de akker of de mesthoop gebruikt, maar dit gruis was daar ook niet meer goed voor (Lucas 14:35). Dus strooide men het op de paden. Vandaar dat Jezus zegt dat het wordt weggeworpen en vertrapt."
            },
            {
                vraag: "Jozef wilde Maria \"in stilte verlaten\" toen bleek dat zij zwanger was. Waarom moest dat officieel geregeld worden, terwijl ze nog niet getrouwd waren?",
                antwoorden: ["Een verloving was al juridisch bindend; verbreken kon alleen met een officiële scheidbrief", "Hij had haar bruidsschat al betaald en die moest hij terugvragen", "Ze woonden al samen, dus hij moest verhuizen", "Alleen een priester mocht een verloving beëindigen"],
                correct: "Een verloving was al juridisch bindend; verbreken kon alleen met een officiële scheidbrief",
                bijbelplaats: "Matteüs 1:19, 24",
                uitleg: "Trouwen ging in twee stappen. Eerst de verloving, waarbij de afspraak juridisch werd vastgelegd — vanaf dat moment heette je al man en vrouw en kon je alleen nog uit elkaar met een scheidbrief. Pas na een tijd van voorbereiding, vaak zo'n jaar, haalde de bruidegom zijn bruid op bij haar ouders. Dan werd de bruiloft gevierd en gingen ze samenwonen. Jozef en Maria zaten dus in die tussenperiode. Dat verklaart waarom Matteüs Jozef \"haar man\" noemt terwijl het huwelijk nog niet voltrokken was."
            },
            {
                vraag: "Jezus hekelt leiders die zeggen: zweren bij de tempel telt niet, maar zweren bij het goud van de tempel wel. Wat was daar mis mee?",
                antwoorden: ["Zo maakten zij van een eed een spel met regels, terwijl je gewoon de waarheid hoort te spreken", "Zij lieten anderen in hun plaats zweren", "Zij zwoeren bij goud, en dat was afgoderij", "Alleen priesters mochten een eed afleggen"],
                correct: "Zo maakten zij van een eed een spel met regels, terwijl je gewoon de waarheid hoort te spreken",
                bijbelplaats: "Matteüs 23:16-22; 5:37",
                uitleg: "Sommige leiders hadden regels bedacht over welke eed wel telde en welke niet. Zwoer je bij de tempel, dan hoefde je je belofte niet na te komen. Zwoer je bij het goud van de tempel, dan wel. Jezus zegt dat dit nergens op slaat: het goud is juist heilig omdat het in de tempel is, en wie bij de tempel zweert, zweert bij God die daar woont. Zo werd een eed een trucje om onder je belofte uit te komen. Jezus wil dat je gewoon de waarheid spreekt: laat je ja ja zijn en je nee nee."
            },
            {
                vraag: "De tien meisjes wachtten 's nachts op de bruidegom, maar hij liet lang op zich wachten. Wat deden de meisjes in de tussentijd?",
                antwoorden: ["Ze vielen allemaal in slaap", "De verstandige meisjes bleven wakker, de anderen vielen in slaap", "Ze zongen liederen om wakker te blijven", "Ze gingen om beurten op de uitkijk staan"],
                correct: "Ze vielen allemaal in slaap",
                bijbelplaats: "Matteüs 25:5"
            },
            {
                vraag: "Jezus vertelt over een net dat wordt uitgeworpen en allerlei vissen vangt. Wat voor net was dat?",
                antwoorden: ["Een groot sleepnet, dat vol vissen naar het strand werd getrokken", "Een klein rond net dat je vanaf de oever uitwierp", "Een fuik die je 's nachts liet staan", "Een net dat je aan een lange stok voor je uit hield"],
                correct: "Een groot sleepnet, dat vol vissen naar het strand werd getrokken",
                bijbelplaats: "Matteüs 13:47-48"
            },
            {
                vraag: "Van het geld van Judas kochten de priesters \"de akker van de pottenbakker\". Waarvoor gebruikten ze die akker?",
                antwoorden: ["Als begraafplaats voor vreemdelingen", "Als werkplaats voor de pottenbakkers van de tempel", "Als marktplaats voor de pelgrims", "Als weiland voor de offerdieren"],
                correct: "Als begraafplaats voor vreemdelingen",
                bijbelplaats: "Matteüs 27:7"
            },
            {
                vraag: "In de gelijkenis van de onbarmhartige dienaar laat die dienaar zijn medeknecht in de gevangenis zetten tot hij betaalt. Kon iemand in die tijd echt gevangengezet worden voor een schuld?",
                antwoorden: ["Ja, een schuldeiser kon iemand via de rechter laten opsluiten tot de schuld betaald was", "Nee, wie zijn schulden niet betaalde, werd het land uitgezet", "Ja, maar alleen bij schulden aan de koning", "Nee, schulden werden altijd na zeven jaar kwijtgescholden"],
                correct: "Ja, een schuldeiser kon iemand via de rechter laten opsluiten tot de schuld betaald was",
                bijbelplaats: "Matteüs 18:30; 5:25-26"
            },
            {
                vraag: "Een zieke vrouw raakte \"de zoom van Zijn kleed\" aan. Wat zat daar precies?",
                antwoorden: ["Kwastjes die elke Joodse man aan zijn mantel droeg, om aan de geboden te denken", "De gouden rand die alleen leraren mochten dragen", "Een strook met daarop zijn naam geborduurd", "De rand die je opvouwde om er geld in te bewaren"],
                correct: "Kwastjes die elke Joodse man aan zijn mantel droeg, om aan de geboden te denken",
                bijbelplaats: "Matteüs 9:20",
                uitleg: "In Numeri 15 staat dat de Israëlieten kwastjes aan de hoeken van hun kleren moesten maken, met een blauwe draad erin. Ze waren bedoeld als geheugensteun: zie je ze, dan denk je aan Gods geboden. Jezus droeg ze dus gewoon, zoals iedere Joodse man. Later verwijt Hij sommige leiders dat ze hun kwastjes extra lang maken — hetzelfde verwijt als bij de brede gebedsriemen: op zich goed, maar zij deden het om gezien te worden."
            },
            {
                vraag: "Jezus verwijst naar David, die de \"toonbroden\" at. Wat waren dat?",
                antwoorden: ["Twaalf broden die in het heiligdom lagen, alleen bestemd voor de priesters", "De broden die bij een offer werden verbrand", "Broden die aan de armen bij de tempelpoort werden uitgedeeld", "Het brood dat bij het Joodse paasfeest Pesach op tafel kwam"],
                correct: "Twaalf broden die in het heiligdom lagen, alleen bestemd voor de priesters",
                bijbelplaats: "Matteüs 12:4"
            },
            {
                vraag: "De vijf onverstandige meisjes namen geen olie mee voor hun lampen. Wat voor olie was dat?",
                antwoorden: ["Olijfolie, de gewone brandstof voor lampen in die tijd", "Dierlijk vet dat men smolt boven het vuur", "Kostbare parfumolie uit het oosten", "Aardolie die men uit de bodem bij de Dode Zee haalde"],
                correct: "Olijfolie, de gewone brandstof voor lampen in die tijd",
                bijbelplaats: "Matteüs 25:3"
            },
            {
                vraag: "Toen Jezus bij het huis van Jaïrus kwam, was diens dochter net gestorven. Er waren fluitspelers en een luidruchtige menigte. Wat deden die daar?",
                antwoorden: ["Zij hoorden bij de rouw: men huurde muzikanten en klaagvrouwen in", "Zij hadden een dokter laten halen en wachtten tot die kwam", "Zij oefenden voor de tempeldienst van de volgende dag", "Zij verjoegen met lawaai de dieren van het erf"],
                correct: "Zij hoorden bij de rouw: men huurde muzikanten en klaagvrouwen in",
                bijbelplaats: "Matteüs 9:23",
                uitleg: "Rouwen deed je in het openbaar en met veel geluid. Men huurde fluitspelers en klaagvrouwen in. In de Joodse wetten die iets later zijn opgeschreven, staat zelfs dat een man bij de begrafenis van zijn vrouw, hoe arm hij ook was, minstens twee fluitspelers en één klaagvrouw moest inhuren. Luid misbaar was een teken van respect voor de gestorvene. Jezus zei dat het meisje sliep. De mensen lachten Hem uit. Hij stuurde hen allemaal weg, nam haar hand, en ze stond op."
            },
            {
                vraag: "Jezus noemt sommige leiders \"witgepleisterde graven\". Waarom waren graven wit gekalkt?",
                antwoorden: ["Zodat niemand er per ongeluk op stapte en onrein werd", "Zodat de familie het graf makkelijk kon terugvinden", "Omdat wit de kleur van de rouw was", "Omdat kalk het gesteente tegen regen beschermde"],
                correct: "Zodat niemand er per ongeluk op stapte en onrein werd",
                bijbelplaats: "Matteüs 23:27",
                uitleg: "Wie een graf aanraakte, was zeven dagen onrein en kon dan niet meedoen aan de tempeldienst. Daarom werden graven elk voorjaar opnieuw wit gekalkt, een maand voor Pesach, zodat de duizenden pelgrims die dan naar Jeruzalem trokken er niet per ongeluk op stapten. Die witte kalk was dus geen versiering, maar een waarschuwingsbord. En zo bedoelt Jezus het ook: je kunt er van buiten keurig uitzien en toch niet leven zoals God het vraagt."
            },
            {
                vraag: "Jezus zegt dat je jonge wijn niet in oude zakken doet. Waar waren die \"zakken\" van gemaakt?",
                antwoorden: ["Van dierenhuid, die meerekte als de wijn ging gisten", "Van geweven stof met pek aan de binnenkant", "Van gevlochten riet met een deksel erop", "Van gebakken klei met een nauwe hals"],
                correct: "Van dierenhuid, die meerekte als de wijn ging gisten",
                bijbelplaats: "Matteüs 9:17"
            },
            {
                vraag: "Op een sabbat liepen Jezus en Zijn leerlingen door de korenvelden. De leerlingen hadden honger en plukten aren. Wat is een aar?",
                antwoorden: ["De top van de graanhalm, waar de korrels in zitten", "De sikkel waarmee het graan werd afgesneden", "De bundel stro die na het maaien overblijft", "Het smalle pad dat dwars door de akker loopt"],
                correct: "De top van de graanhalm, waar de korrels in zitten",
                bijbelplaats: "Matteüs 12:1"
            }
        ]
    },
    // Marcus — vragenpool (71 vragen: beginner 16, advanced 24, expert 31)
    "Marcus": {
        beginner: [
            {
                vraag: "Wie doopte Jezus in de rivier de Jordaan?",
                antwoorden: ["Jozef", "Johannes de Doper", "Mozes", "Zacharias"],
                correct: "Johannes de Doper",
                bijbelplaats: "Marcus 1:9"
            },
            {
                vraag: "Met wie eet Jezus aan tafel, tot ergernis van de farizeeën?",
                antwoorden: ["Met de sadduceeën", "Met tollenaars en zondaars", "Met de leerlingen van Johannes de Doper", "Met soldaten"],
                correct: "Met tollenaars en zondaars",
                bijbelplaats: "Marcus 2:15-16"
            },
            {
                vraag: "Hoeveel apostelen koos Jezus uit om Hem te vergezellen?",
                antwoorden: ["7", "10", "12", "40"],
                correct: "12",
                bijbelplaats: "Marcus 3:13-19"
            },
            {
                vraag: "Wat deed Jezus met het dochtertje van Jaïrus, dat was overleden?",
                antwoorden: ["Hij zei tegen de familie dat ze moesten blijven bidden", "Hij nam haar bij de hand en zei: \"Talita koemi\" (Meisje, sta op), en ze stond op", "Hij gaf haar medicijnen", "Hij pakte haar bij de hand en beloofde dat de dokters haar snel beter zouden maken"],
                correct: "Hij nam haar bij de hand en zei: \"Talita koemi\" (Meisje, sta op), en ze stond op",
                bijbelplaats: "Marcus 5:41-42"
            },
            {
                vraag: "Wat deed Jezus toen mensen kinderen bij Hem brachten en de leerlingen dat wilden tegenhouden?",
                antwoorden: ["Hij liet ze wegsturen, want ze maakten veel te veel lawaai", "Hij omarmde de kinderen en zegende hen", "Hij gaf de leerlingen gelijk, die vonden dat ze terug moesten komen als ze wat ouder waren", "Hij zei dat ze de volgende dag terug mochten komen, want Hij was net begonnen met een lange preek"],
                correct: "Hij omarmde de kinderen en zegende hen",
                bijbelplaats: "Marcus 10:13-16"
            },
            {
                vraag: "Op welk dier reed Jezus toen Hij Jeruzalem binnenkwam?",
                antwoorden: ["Een muildier", "Een kameel", "Een veulen van een ezel", "Een groot wit strijdpaard"],
                correct: "Een veulen van een ezel",
                bijbelplaats: "Marcus 11:7 · Matteüs 21:5-7 · Johannes 12:14-15 · Zacharia 9:9",
                uitleg: "Marcus spreekt alleen van een veulen; dat het een jonge ezel was, lezen we bij Matteüs en Johannes. Een koning die ten oorlog trok, kwam meestal op een paard. Jezus koos bewust een ezel, zoals de profeet Zacharia had aangekondigd: een nederige koning die vrede brengt. Zo liet Hij zien wat voor koning Hij wilde zijn."
            },
            {
                vraag: "Kort na Zijn intocht in Jeruzalem deed Jezus iets in de tempel waardoor er veel ophef ontstond. Wat deed Hij?",
                antwoorden: ["Hij ging stil bidden", "Hij joeg de geldwisselaars en duivenverkopers eruit", "Hij hield een wedstrijd wie het mooiste gebed kon zeggen", "Hij vroeg de priesters de tempel feestelijk te versieren"],
                correct: "Hij joeg de geldwisselaars en duivenverkopers eruit",
                bijbelplaats: "Marcus 11:15-17"
            },
            {
                vraag: "Wat at en dronk Jezus met Zijn leerlingen tijdens het Laatste Avondmaal, toen Hij zei: \"Dit is Mijn lichaam\" en \"Dit is Mijn bloed\"?",
                antwoorden: ["Brood en wijn", "Vis en water", "Vijgen en honing", "Druiven en olie"],
                correct: "Brood en wijn",
                bijbelplaats: "Marcus 14:22-24"
            },
            {
                vraag: "Waar werd Jezus gekruisigd?",
                antwoorden: ["Op de Olijfberg", "Op Golgota", "In de tuin van Getsemane bij de olijfbomen", "Bij de Jordaan"],
                correct: "Op Golgota",
                bijbelplaats: "Marcus 15:22"
            },
            {
                vraag: 'Wat betekent het woord "Messias"?',
                antwoorden: ['De gezalfde: de redder die God beloofd had', "De koning van de Romeinen", "De leider van de tempel", "Een hemelse engel"],
                correct: 'De gezalfde: de redder die God beloofd had',
                bijbelplaats: "Marcus 8:29 · Johannes 1:41"
            },
            {
                vraag: 'Wat betekent het woord "evangelie"?',
                antwoorden: ["Goed nieuws", "Heilig boek", "Lange reis", "Oude wet"],
                correct: "Goed nieuws",
                bijbelplaats: "Marcus 1:1"
            },
            {
                vraag: 'Johannes de Doper riep de mensen op tot "bekering". Wat betekent dat?',
                antwoorden: ["Je omkeren naar God: stoppen met het verkeerde en een nieuwe weg inslaan", "Jezelf onderdompelen in de rivier en daarna nooit meer iets verkeerds doen", "Al je geld weggeven aan de tempel", "Naar een ander land verhuizen"],
                correct: "Je omkeren naar God: stoppen met het verkeerde en een nieuwe weg inslaan",
                bijbelplaats: "Marcus 1:4"
            },
            {
                vraag: 'Jezus sprak heel vaak over het "koninkrijk van God". Wat bedoelde Hij daarmee?',
                antwoorden: ["Het land Israël op de kaart", "Dat God als koning regeert, en mensen gaan leven zoals Hij het bedoeld heeft", "Het paleis van koning Herodes", "Een groot en machtig koninkrijk dat Jezus met een sterk leger zou veroveren op de Romeinen"],
                correct: "Dat God als koning regeert, en mensen gaan leven zoals Hij het bedoeld heeft",
                bijbelplaats: "Marcus 1:15"
            },
            {
                vraag: 'Wat is een "wonder" in de Bijbel?',
                antwoorden: ["Een spannend verhaal dat eigenlijk niemand echt gelooft", "Een bijzondere gebeurtenis die je niet gewoon kunt verklaren, en die Gods kracht laat zien", "Niets — wonderen bestaan gewoon niet", "Een natuurverschijnsel dat de mensen uit de Bijbel nog niet konden verklaren, zoals onweer"],
                correct: "Een bijzondere gebeurtenis die je niet gewoon kunt verklaren, en die Gods kracht laat zien",
                bijbelplaats: "Marcus 4:39"
            },
            {
                vraag: "Bij de doop van Jezus daalde de Heilige Geest op Hem neer. Met welk dier wordt de Geest daarbij vergeleken?",
                antwoorden: ["Een adelaar", "Een duif", "Een gans", "Een mus"],
                correct: "Een duif",
                bijbelplaats: "Marcus 1:10 · Lucas 3:22"
            },
            {
                vraag: "Welke gelijkenis vertelde Jezus over een man die zaad zaaide op vier verschillende soorten grond?",
                antwoorden: ["De gelijkenis van de verloren zoon", "De gelijkenis van de zaaier", "De gelijkenis van de talenten", "De gelijkenis van de wijngaard"],
                correct: "De gelijkenis van de zaaier",
                bijbelplaats: "Marcus 4:3-9"
            }
        ],
        advanced: [
            {
                vraag: "Wat zei Petrus toen Jezus aan Zijn leerlingen vroeg wie Hij volgens hen was?",
                antwoorden: ["U bent een profeet", "U bent de Messias", "U bent Mozes' opvolger", "U bent de zoon van Jozef"],
                correct: "U bent de Messias",
                bijbelplaats: "Marcus 8:29"
            },
            {
                vraag: "Wat zei Jezus dat iemand moet doen die Hem wil volgen?",
                antwoorden: ["Eerst een jaar in de leer gaan bij een rabbi", "Zichzelf verloochenen en zijn kruis op zich nemen", "Op een berg gaan wonen", "Elke dag naar de tempel in Jeruzalem gaan om daar te bidden"],
                correct: "Zichzelf verloochenen en zijn kruis op zich nemen",
                bijbelplaats: "Marcus 8:34"
            },
            {
                vraag: "Wat deden de leerlingen toen Jezus over het water op hen toekwam?",
                antwoorden: ["Ze sprongen overboord en zwommen naar Jezus toe", "Ze schreeuwden van angst, want ze dachten dat het een spook was", "Ze roeiden zo hard mogelijk de andere kant op", "Ze schreeuwden naar Hem en vroegen wie Hij was"],
                correct: "Ze schreeuwden van angst, want ze dachten dat het een spook was",
                bijbelplaats: "Marcus 6:49-50"
            },
            {
                vraag: "Wat antwoordde Jezus toen iemand Hem vroeg wat het belangrijkste gebod was?",
                antwoorden: ["Heb de Heer uw God lief met heel uw hart en uw naaste als uzelf", "Houd je aan alle voorschriften over rein en onrein voedsel", "Eer uw vader en moeder", "Houd de sabbat heilig"],
                correct: "Heb de Heer uw God lief met heel uw hart en uw naaste als uzelf",
                bijbelplaats: "Marcus 12:29-31"
            },
            {
                vraag: "Wat deed Jezus met een vijgenboom die geen vruchten droeg, vlak voor de tempelreiniging?",
                antwoorden: ["Hij plukte er bladeren af", "Hij vervloekte hem, waarna de boom verdorde", "Hij plantte er een nieuwe boom naast die wél vruchten droeg", "Hij liet hem met rust"],
                correct: "Hij vervloekte hem, waarna de boom verdorde",
                bijbelplaats: "Marcus 11:12-14, 20-21"
            },
            {
                vraag: "Jezus zag een arme weduwe in de tempel iets doen en zei dat zij meer gaf dan alle rijken. Wat deed ze?",
                antwoorden: ["Ze bracht een duif als offer", "Ze gaf twee kleine muntjes, alles wat ze had", "Ze zong vaak mooie liederen in de tempel", "Ze maakte de tempel schoon"],
                correct: "Ze gaf twee kleine muntjes, alles wat ze had",
                bijbelplaats: "Marcus 12:41-44",
                uitleg: "Die muntjes heetten lepta. Een lepton was het kleinste muntje dat er in omloop was; twee lepta waren samen precies één quadrans, zegt Marcus — heel weinig geld. Toch prees Jezus haar het meest, want de rijken gaven van hun overvloed, maar zij gaf alles wat ze had."
            },
            {
                vraag: "Welke leerling sprak Jezus rechtstreeks aan toen Hij Zijn leerlingen in Getsemane slapend aantrof?",
                antwoorden: ["Jakobus", "Petrus", "Tomas", "Johannes"],
                correct: "Petrus",
                bijbelplaats: "Marcus 14:37"
            },
            {
                vraag: "Op welk uur van de dag werd het donker terwijl Jezus aan het kruis hing?",
                antwoorden: ["Vanaf het derde uur (9 uur 's morgens)", "Vanaf het zesde uur (12 uur 's middags)", "Vanaf het negende uur (3 uur 's middags)", "Vanaf zonsondergang"],
                correct: "Vanaf het zesde uur (12 uur 's middags)",
                bijbelplaats: "Marcus 15:33",
                uitleg: `In Jezus' tijd telde men de uren van de dag vanaf zonsopgang. Het eerste uur begon dus zodra het licht werd, en de twaalf uren liepen door tot zonsondergang. Het zesde uur is daarmee het middelste uur van de dag: rond de middag.

Jezus werd gekruisigd rond het Pesachfeest, in het voorjaar. Dag en nacht zijn dan bijna even lang, dus het zesde uur viel toen inderdaad rond 12 uur 's middags. De duisternis hield aan tot het negende uur: ongeveer 3 uur 's middags.`
            },
            {
                vraag: "Wat zei de Romeinse hoofdman die bij het kruis stond, toen Jezus stierf?",
                antwoorden: ["Nu kunnen we eindelijk terug naar de kazerne", "Werkelijk, deze mens was Gods Zoon", "Wat een trieste dag is dit voor Jeruzalem", "Dit was vast een groot profeet uit vroeger tijden"],
                correct: "Werkelijk, deze mens was Gods Zoon",
                bijbelplaats: "Marcus 15:39"
            },
            {
                vraag: "Wat gebeurde er nadat Jezus de wind en de golven had toegesproken?",
                antwoorden: ["De storm ging liggen, maar pas na een uur", "Het werd meteen helemaal stil op het meer", "De regen hield op, maar de wind bleef waaien", "De boot werd toch omvergeblazen en ze vielen in het water"],
                correct: "Het werd meteen helemaal stil op het meer",
                bijbelplaats: "Marcus 4:39"
            },
            {
                vraag: "Op de sabbat, de rustdag, plukten Jezus' leerlingen aren, en daar kreeg Hij kritiek op. Hoe keek Jezus tegen de sabbat aan?",
                antwoorden: ["Wie op de sabbat werkt of geneest, overtreedt de wet van Mozes zwaar", "De sabbat is er voor de mens, en niet de mens voor de sabbat", "De sabbat geldt alleen voor de priesters", "Op de sabbat moet je de hele dag in de synagoge blijven"],
                correct: "De sabbat is er voor de mens, en niet de mens voor de sabbat",
                bijbelplaats: "Marcus 2:23-27"
            },
            {
                vraag: 'Wat was een "schriftgeleerde"?',
                antwoorden: ["Iemand die heel veel boeken gelezen had", "Een kenner van de heilige boeken, die ze aan anderen uitlegde", "Iemand die de belastingregels aan het volk kon uitleggen", "Iemand die de Romeinse wet uit zijn hoofd kende"],
                correct: "Een kenner van de heilige boeken, die ze aan anderen uitlegde",
                bijbelplaats: "Marcus 12:28"
            },
            {
                vraag: "De Romeinen verdeelden de nacht in vier \"wachten\". Jezus noemde ze toen Hij sprak over waken. Welke vier waren dat?",
                antwoorden: ["'s Ochtends, 's middags, 's avonds en 's nachts", "De avond, middernacht, het hanengekraai en de vroege ochtend", "De schemering, het eerste licht, de dageraad en de zonsopgang", "Het eerste, tweede, derde en vierde uur"],
                correct: "De avond, middernacht, het hanengekraai en de vroege ochtend",
                bijbelplaats: "Marcus 13:35"
            },
            {
                vraag: "De vrouwen kochten geurige olie om Jezus te zalven. Wat wilden zij daarmee laten zien?",
                antwoorden: ["Eerbied en genegenheid voor iemand die hun dierbaar was", "Dat zij geloofden dat Jezus uit de dood zou opstaan", "Dat zij rijker waren dan de andere leerlingen van Jezus", "Dat zij niet bang waren voor de wachters bij het graf"],
                correct: "Eerbied en genegenheid voor iemand die hun dierbaar was",
                bijbelplaats: "Marcus 16:1",
                uitleg: "Een lichaam werd bij de begrafenis in linnen doeken gewikkeld, vaak met geurige kruiden. Dat was een teken van eerbied en genegenheid, geen poging om het lichaam te bewaren zoals in Egypte gebeurde. Marcus vertelt dat Jozef van Arimatea Jezus op vrijdag in linnen wikkelde, vlak voordat de sabbat begon; Johannes voegt eraan toe dat Nikodemus mirre en aloë meebracht.\n\nToen de sabbat voorbij was, op zaterdagavond, kochten de vrouwen nog geurige olie, en zondag bij het eerste licht gingen zij op weg: dit was het laatste wat zij nog voor Hem konden doen."
            },
            {
                vraag: "De farizeeën verweten de leerlingen dat zij met ongewassen handen aten. Waar ging dat om?",
                antwoorden: ["Om een religieus gebruik van reiniging, niet om hygiëne", "Om vieze handen schoon te wassen na het werk op het land", "Om een regel van de Romeinse bezetter", "Om een afspraak die alleen in de tempel gold"],
                correct: "Om een religieus gebruik van reiniging, niet om hygiëne",
                bijbelplaats: "Marcus 7:3"
            },
            {
                vraag: "De mensen noemen Jezus \"de timmerman\". Wat maakte een timmerman in die tijd vooral?",
                antwoorden: ["Deuren, balken, ploegen en jukken voor de ossen — alles van hout in dorp en huis", "Vooral houten speelgoed voor de kinderen in het dorp", "Vooral boten, want het meer was dichtbij", "Beelden en versieringen voor de tempel"],
                correct: "Deuren, balken, ploegen en jukken voor de ossen — alles van hout in dorp en huis",
                bijbelplaats: "Marcus 6:3 · Matteüs 13:55 · Lucas 3:23",
                uitleg: "Marcus gebruikt hier het Griekse woord <span class='grieks'>τέκτων</span> (tektōn). Dat is breder dan ons \"timmerman\": het betekent vakman of bouwer — iemand die met zijn handen maakt wat een dorp nodig heeft. Meestal ging het om hout: deuren en dakbalken, ploegen en jukken voor de ossen.\n\nJustinus, een christen uit de tweede eeuw, vertelt dat Jezus ploegen en jukken maakte — zo werd het in de vroege kerk doorverteld. Matteüs noemt ook Jozef een timmerman, en een zoon leerde meestal het vak van zijn vader. Lucas vertelt dat Jezus ongeveer dertig was toen Hij begon te preken; tot dan was dit gewoon Zijn werk."
            },
            {
                vraag: "Jezus zegt dat een kameel makkelijker door het oog van een naald gaat dan dat een rijke het koninkrijk van God binnengaat. Waarom koos Hij juist die twee?",
                antwoorden: ["Zo maakte Hij een onmogelijk beeld: iets heel groots door een piepklein gaatje", "Naalden waren in die tijd zo groot dat een jonge kameel er bijna doorheen paste", "Kamelen waren duur, dus alleen rijken hadden er een", "Beide waren dingen die iedereen dagelijks om zich heen zag"],
                correct: "Zo maakte Hij een onmogelijk beeld: iets heel groots door een piepklein gaatje",
                bijbelplaats: "Marcus 10:25"
            },
            {
                vraag: "Bij Jezus komt een man die melaats is. Wat betekende het in die tijd om melaats te zijn?",
                antwoorden: ["Je had een huidziekte waardoor je onrein was en apart van anderen moest wonen", "Je was blind geboren en moest bedelen langs de kant van de weg", "Je kon niet lopen en moest overal naartoe gedragen worden", "Je had hoge koorts en moest dagenlang in bed blijven"],
                correct: "Je had een huidziekte waardoor je onrein was en apart van anderen moest wonen",
                bijbelplaats: "Marcus 1:40-42 · Leviticus 13:45-46",
                uitleg: "In de Bijbel is \"melaatsheid\" een verzamelnaam voor allerlei huidaandoeningen, niet één bepaalde ziekte. Wie zo'n aandoening had, gold als onrein en moest volgens de wet van Mozes apart van anderen wonen, buiten de woonplaats. Daarom is het zo bijzonder wat Jezus doet: Hij raakt de man aan."
            },
            {
                vraag: "Als Jezus een dove man geneest, zegt Hij \"Effata\". Marcus schrijft de vertaling er meteen bij. Wat betekent het?",
                antwoorden: ["Ga open", "Sta op", "Wees stil", "Kom hier"],
                correct: "Ga open",
                bijbelplaats: "Marcus 7:34"
            },
            {
                vraag: "Toen Jezus stierf, scheurde het voorhangsel van de tempel in tweeën. Wat was het voorhangsel?",
                antwoorden: ["Een groot gordijn in het heiligdom van de tempel", "De brede stenen trap die naar de ingang van de tempel omhoogliep", "Het dak boven de binnenplaats waar de mensen samenkwamen", "De poort waardoor alleen priesters naar binnen mochten"],
                correct: "Een groot gordijn in het heiligdom van de tempel",
                bijbelplaats: "Marcus 15:38",
                uitleg: "Het tempelgebouw had twee grote gordijnen: één bij de ingang van het heiligdom, en één voor het allerheiligste, waar alleen de hogepriester één keer per jaar naar binnen mocht. Marcus zegt niet welk van de twee scheurde. Veel uitleggers denken aan het binnenste, omdat de brief aan de Hebreeën dat gordijn verbindt met de weg naar God die door Jezus is geopend."
            },
            {
                vraag: "In de gelijkenis van de wijngaard en de pachters plant een man een wijngaard, graaft een kuil voor de wijnpers en bouwt een wachttoren. Waarvoor diende die toren?",
                antwoorden: ["Om de wijngaard te bewaken tegen dieven en dieren", "Om de druiven in te drogen na de oogst", "Om van bovenaf te zien of de druiven al rijp waren", "Om de wijn koel te bewaren in de zomer"],
                correct: "Om de wijngaard te bewaken tegen dieven en dieren",
                bijbelplaats: "Marcus 12:1"
            },
            {
                vraag: "In een gelijkenis van Jezus verhuurt de eigenaar van een wijngaard zijn land aan pachters en gaat op reis. Wat is een pachter?",
                antwoorden: ["Iemand die grond van een ander bewerkt en een deel van de oogst afstaat", "Iemand die de grond koopt en er zelf eigenaar van wordt", "Iemand die als dagloner per dag betaald wordt", "Iemand die het land bewaakt maar er niet op werkt"],
                correct: "Iemand die grond van een ander bewerkt en een deel van de oogst afstaat",
                bijbelplaats: "Marcus 12:1-2"
            },
            {
                vraag: "Jezus spreekt over iemand met een molensteen om zijn hals. Wat is een molensteen?",
                antwoorden: ["Een zware ronde steen om graan mee te malen", "De steen waarmee een graf werd afgesloten", "De steen waarop het altaar was gebouwd", "Een steen die men in de put liet zakken om water te halen"],
                correct: "Een zware ronde steen om graan mee te malen",
                bijbelplaats: "Marcus 9:42"
            },
            {
                vraag: "Pilatus vroeg wat Jezus eigenlijk verkeerd had gedaan, en toch liet hij Hem kruisigen. Welke reden noemt Marcus daarvoor?",
                antwoorden: ["Hij wilde het volk zijn zin geven", "De keizer in Rome had het hem bevolen", "De Romeinse wet liet hem geen keus", "Jezus had hem in het openbaar beledigd"],
                correct: "Hij wilde het volk zijn zin geven",
                bijbelplaats: "Marcus 15:14-15"
            }
        ],
        expert: [
            {
                vraag: "Wat is een opvallend woord dat in het evangelie van Marcus heel vaak voorkomt, en dat de snelheid van zijn verhaal aangeeft?",
                antwoorden: ["Vrede", "Meteen (of terstond)", "Wacht", "Zwijg"],
                correct: "Meteen (of terstond)",
                bijbelplaats: "Marcus 1:10, 18 en vele andere plaatsen"
            },
            {
                vraag: "Waar begint het Marcus-evangelie mee?",
                antwoorden: ["Het begin van het verhaal van Jezus", "Het begin van het evangelie van Jezus Christus, de Zoon van God", "Het geslachtsregister van Jezus, helemaal terug tot aan koning David", "Er was eens, lang geleden, in een land hier ver vandaan"],
                correct: "Het begin van het evangelie van Jezus Christus, de Zoon van God",
                bijbelplaats: "Marcus 1:1"
            },
            {
                vraag: "Jezus wekte het dochtertje van Jaïrus op. Hoe oud was dit meisje?",
                antwoorden: ["Vijf jaar", "Twaalf jaar", "Zestien jaar", "Acht jaar"],
                correct: "Twaalf jaar",
                bijbelplaats: "Marcus 5:42"
            },
            {
                vraag: "Hoe noemde de bezetene in het gebied van de Gerasenen de demonen die in hem zaten?",
                antwoorden: ["Wij zijn de heersers van heel dit gebied", "Legioen, want we zijn met velen", "Storm, want we razen als de wind", "Beëlzebul"],
                correct: "Legioen, want we zijn met velen",
                bijbelplaats: "Marcus 5:9"
            },
            {
                vraag: "Marcus opent met een citaat dat hij toeschrijft aan de profeet Jesaja. De regel over de stem die roept in de woestijn komt daar inderdaad vandaan. Maar de regel ervoor — \"Ik zend Mijn bode voor Je uit\" — komt uit een ander boek. Uit welk boek komt die regel?",
                antwoorden: ["Jeremia", "Maleachi", "Daniël", "Ezechiël"],
                correct: "Maleachi",
                bijbelplaats: "Marcus 1:2-3 · Maleachi 3:1 · Exodus 23:20 · Jesaja 40:3",
                uitleg: "Marcus brengt hier woorden uit verschillende boeken samen. \"Ik zend Mijn bode voor Je uit\" komt uit Maleachi, en ook in Exodus belooft God dat Hij een bode voor Zijn volk uitzendt. De stem die roept in de woestijn komt uit Jesaja. Marcus noemt alleen Jesaja, de bekendste van de profeten. In sommige oudere bijbels, zoals de Statenvertaling, staat er \"in de profeten\"."
            },
            {
                vraag: "Welke Aramese woorden sprak Jezus uit toen Hij het dochtertje van Jaïrus opwekte uit de dood?",
                antwoorden: ["Korban", "Talita koemi", "Effata", "Maranata"],
                correct: "Talita koemi",
                bijbelplaats: "Marcus 5:41",
                uitleg: "Talita koemi betekent \"Meisje, Ik zeg je, sta op\". Marcus schrijft vaker Aramese woorden op zoals Jezus ze uitsprak, en zet de vertaling er meteen achter — hij schreef voor lezers die die taal niet kenden. Zo doet hij het ook bij effata (\"Ga open\") en abba (\"Vader\")."
            },
            {
                vraag: "Welke drie leerlingen nam Jezus mee de berg op bij Zijn verheerlijking, en ook mee naar Getsemane?",
                antwoorden: ["Petrus, Andreas en Filippus", "Petrus, Jakobus en Johannes", "Petrus, Johannes en Matteüs", "Jakobus, Johannes en Tomas"],
                correct: "Petrus, Jakobus en Johannes",
                bijbelplaats: "Marcus 9:2; 14:33"
            },
            {
                vraag: "Jezus riep aan het kruis in Zijn eigen taal: \"Eloï, Eloï, lema sabachtani.\" Wat betekenen deze woorden?",
                antwoorden: ["Mijn God, Mijn God, waarom hebt U Mij verlaten?", "Meisje, sta op", "Ga open", "Kom, onze Heer!"],
                correct: "Mijn God, Mijn God, waarom hebt U Mij verlaten?",
                bijbelplaats: "Marcus 15:34"
            },
            {
                vraag: "Bij de strikvraag over belasting aan de keizer liet Jezus een munt brengen met de afbeelding van de keizer erop. Welke munt was dat?",
                antwoorden: ["Een denarie", "Een talent", "Een pond", "Een sikkel"],
                correct: "Een denarie",
                bijbelplaats: "Marcus 12:15-16"
            },
            {
                vraag: "De arme weduwe gooide twee van de allerkleinste muntjes in de offerkist. Hoe heetten die muntjes?",
                antwoorden: ["Denariën", "Lepta", "Ponden", "Talenten"],
                correct: "Lepta",
                bijbelplaats: "Marcus 12:42",
                uitleg: "De muntjes die de arme weduwe gaf, heten in het Grieks lepta (één lepton); twee lepta waren samen precies één quadrans. In oudere Nederlandse bijbels heten ze penningen — wat dat woord daar precies aanduidt, lees je in Ontdekken bij Geld, onder Grieks geld."
            },
            {
                vraag: "De Romeinen verdeelden de nacht in \"nachtwaken\". In hoeveel wachten, en hoe lang duurde elk ongeveer?",
                antwoorden: ["Vier wachten van elk ongeveer drie uur", "Drie wachten van elk ongeveer vier uur", "Twee wachten van elk ongeveer zes uur", "Zes wachten van elk ongeveer twee uur"],
                correct: "Vier wachten van elk ongeveer drie uur",
                bijbelplaats: "Marcus 13:35",
                uitleg: "De Romeinen verdeelden de nacht — van zonsondergang tot zonsopgang — in vier gelijke stukken, de \"nachtwaken\". Zo wisten de wachters wanneer ze elkaar moesten aflossen.\n\nOmdat de nacht in de winter langer is dan in de zomer, duurde een nachtwaak niet altijd even lang: in de winter bijna drieënhalf uur, in de zomer nog geen tweeënhalf. Gemiddeld over het jaar kwam het uit op ongeveer drie uur.\n\nIn Marcus 13:35 noemt Jezus deze vier wachten stuk voor stuk, als beeld voor waakzaam blijven."
            },
            {
                vraag: "In de tijd van de Bijbel liep Israël van Dan in het noorden tot Berseba in het zuiden. Hoeveel kilometer was dat ongeveer?",
                antwoorden: ["Ongeveer 120 kilometer", "Ongeveer 400 kilometer", "Ongeveer 240 kilometer", "Ongeveer 750 kilometer"],
                correct: "Ongeveer 240 kilometer",
                bijbelplaats: "Rechters 20:1 · 1 Samuël 3:20",
                uitleg: "Israël was in de tijd van de Bijbel verrassend klein. Van Dan in het noorden tot Berseba in het zuiden was het ongeveer 240 kilometer, en \"van Dan tot Berseba\" werd dan ook de vaste uitdrukking voor het hele land. Van west naar oost, van de zee tot de Jordaan, was het nog veel smaller: soms maar 50 tot 90 kilometer. Die breedte kon je in een paar dagen te voet doorkruisen.\n\nDie uitdrukking komt uit het Oude Testament; in de tijd van Jezus was het gebied verdeeld in Galilea, Samaria en Judea. Het Israël van vandaag is bijna twee keer zo lang."
            },
            {
                vraag: "Vlak voor de verheerlijking op de berg was Jezus bij Caesarea Filippi, aan de voet van de hoogste berg in de wijde omtrek. Welke berg is dat?",
                antwoorden: ["De berg Tabor", "De berg Sinaï", "De berg Hermon", "De Olijfberg"],
                correct: "De berg Hermon",
                bijbelplaats: "Marcus 8:27; 9:2",
                uitleg: "De Hermon is met ongeveer 2.800 meter de hoogste berg van de streek, zo hoog dat er zelfs sneeuw op ligt. Aan zijn voet ligt Caesarea Filippi, waar Petrus zei dat Jezus de Messias is.\n\nOp welke berg de verheerlijking plaatsvond, zegt Marcus niet. Al sinds de vierde eeuw wijst de traditie de berg Tabor aan, een losstaande berg van ongeveer 575 meter. Veel uitleggers denken ook aan de Hermon, omdat Jezus vlak daarvoor aan de voet ervan was."
            },
            {
                vraag: '"Messias" is Hebreeuws voor "de gezalfde". Welk woord betekent precies hetzelfde, maar dan in het Grieks?',
                antwoorden: ["Christus", "Rabbi", "Profeet", "Immanuël"],
                correct: "Christus",
                bijbelplaats: "Marcus 8:29 · Johannes 1:41"
            },
            {
                vraag: 'Jezus stierf op het "negende uur". Hoe laat was dat ongeveer?',
                antwoorden: ["Ongeveer drie uur 's middags", "Ongeveer negen uur 's ochtends", "Rond middernacht", "Bij zonsopgang"],
                correct: "Ongeveer drie uur 's middags",
                bijbelplaats: "Marcus 15:33-34"
            },
            {
                vraag: "Jezus zei dat het makkelijker is voor een kameel om door het oog van een naald te gaan dan voor een rijke om het koninkrijk van God binnen te gaan. Wat bedoelde Hij daarmee?",
                antwoorden: [
                    "Dat het uit eigen kracht onmogelijk is — alleen bij God is het mogelijk",
                    "Dat een rijke nooit gered kan worden",
                    "Dat rijke mensen het moeilijker vinden om te delen",
                    "Dat alleen arme mensen in de hemel komen"
                ],
                correct: "Dat het uit eigen kracht onmogelijk is — alleen bij God is het mogelijk",
                bijbelplaats: "Marcus 10:25-27",
                uitleg: "Het is een onmogelijk beeld: een enorme kameel die door een piepklein naaldgaatje moet. Dat kán gewoon niet — en dat is precies de bedoeling. De leerlingen schrikken ervan en vragen: \"Wie kan er dan nog gered worden?\" Jezus antwoordt: \"Bij mensen is dat onmogelijk, maar niet bij God, want bij God is alles mogelijk.\"\n\nEn juist daar zit het hoopvolle. Niemand — rijk of arm — kan zichzelf redden. Maar wat voor mensen onmogelijk is, maakt God mogelijk. Het is dus geen sombere boodschap, maar een uitnodiging om op God te vertrouwen."
            },
            {
                vraag: "Bij Jezus' intocht in Jeruzalem roepen de mensen \"Hosanna!\". Wat roepen ze daarmee eigenlijk?",
                antwoorden: ["Red ons", "Vrede zij met jou", "Leve de koning", "Dank aan God"],
                correct: "Red ons",
                bijbelplaats: "Marcus 11:9 · Psalm 118:25",
                uitleg: "Hosanna is een Hebreeuws woord uit Psalm 118 en betekent letterlijk \"red toch\". In de tijd van Jezus riep men het ook als feestelijke begroeting, om God te loven. Maar eigenlijk is het een gebed om redding."
            },
            {
                vraag: "Jakobus en Johannes kregen van Jezus de bijnaam Boanerges. Marcus vertelt erbij wat dat betekent. Wat is het?",
                antwoorden: ["Zonen van de donder", "Zonen van het licht", "Zonen van de rots", "Zonen van de storm"],
                correct: "Zonen van de donder",
                bijbelplaats: "Marcus 3:17"
            },
            {
                vraag: "Een vrouw brak een albasten kruik en goot dure olie over Jezus' hoofd. Wat is albast?",
                antwoorden: ["Een lichte, doorschijnende steensoort waar men kostbare potjes van maakte", "Een dunne witte stof waarin men flessen wikkelde tegen de warmte", "Een geelbruine houtsoort die alleen in Libanon groeide", "Een dikke laag was waarmee kruiken werden dichtgemaakt"],
                correct: "Een lichte, doorschijnende steensoort waar men kostbare potjes van maakte",
                bijbelplaats: "Marcus 14:3"
            },
            {
                vraag: "Jezus ging bidden in Getsemane, een plek met olijfbomen. Wat betekent die naam?",
                antwoorden: ["Olijfpers", "Stille tuin", "Berg van tranen", "Hof van de koning"],
                correct: "Olijfpers",
                bijbelplaats: "Marcus 14:32"
            },
            {
                vraag: "Marcus schrijft dat het avond werd en dat het de dag vóór de sabbat was. Wanneer begon een nieuwe dag bij de Joden?",
                antwoorden: ["Bij zonsondergang, dus de avond hoorde al bij de volgende dag", "Om middernacht, net als bij ons", "Bij zonsopgang, als het licht werd", "Om twaalf uur 's middags"],
                correct: "Bij zonsondergang, dus de avond hoorde al bij de volgende dag",
                bijbelplaats: "Marcus 15:42",
                uitleg: "Dat verklaart de haast rond de begrafenis van Jezus. Hij stierf op vrijdagmiddag, en zodra de zon onderging, begon de sabbat — dan mocht er niet meer gewerkt worden. Jozef van Arimatea had dus maar een paar uur. Ook de vrouwen moesten wachten tot de sabbat voorbij was; vroeg op zondagmorgen gingen zij naar het graf."
            },
            {
                vraag: "De man die Jezus in het gebied van de Gerasenen van de demonen had bevrijd, ging zijn verhaal vertellen in \"Dekapolis\". Wat was dat?",
                antwoorden: ["Een gebied met tien Griekse steden, de meeste ten oosten van het meer van Galilea en de Jordaan", "De tiende wijk van Jeruzalem", "Een groep van tien dorpen rond Nazaret", "Het gebied waar tien stammen van Israël woonden"],
                correct: "Een gebied met tien Griekse steden, de meeste ten oosten van het meer van Galilea en de Jordaan",
                bijbelplaats: "Marcus 5:19-20",
                uitleg: "Dekapolis betekent letterlijk tien steden. Het was een groep Griekse steden, de meeste ten oosten van het meer van Galilea en de Jordaan, gesticht in de eeuwen vóór Jezus. Er woonden vooral niet-Joden, met Griekse tempels, theaters en badhuizen. Er werden ook varkens gehouden; Joden deden dat niet, want varkens waren voor hen onrein.\n\nDe man kwam zelf uit dat gebied. Jezus stuurde hem terug naar huis, naar zijn eigen mensen, om te vertellen wat God voor hem had gedaan. Zo werd het nieuws over Jezus verteld in een streek waar vooral niet-Joden woonden."
            },
            {
                vraag: "Jezus reisde naar het gebied van Tyrus en Sidon. Wat voor gebied was dat?",
                antwoorden: ["Havensteden aan de kust, buiten Israël, waar vooral niet-Joden woonden", "Twee dorpen vlak bij Nazaret", "Het bergland waar de Samaritanen woonden", "Twee Romeinse legerkampen in de woestijn"],
                correct: "Havensteden aan de kust, buiten Israël, waar vooral niet-Joden woonden",
                bijbelplaats: "Marcus 7:24",
                uitleg: "Tyrus en Sidon waren twee oude havensteden aan de kust van het huidige Libanon, buiten Israël. Ze leefden van de zeehandel en van purperverf, gewonnen uit zeeslakken. Voor een klein beetje verf waren duizenden slakken nodig — vandaar dat purper zo duur was. In het Oude Testament komen ze vaak voor als het toonbeeld van rijkdom en hoogmoed.\n\nDaarmee kwam Jezus in een gebied waar een Joodse leraar niet werd verwacht. Marcus vertelt dat Hij daar onopgemerkt wilde blijven, maar dat lukte niet: juist daar spreekt de Syro-Fenicische vrouw Hem aan over de kruimels onder de tafel."
            },
            {
                vraag: "Tijdens de storm lag Jezus in de boot te slapen. Welke plek in de boot was dat?",
                antwoorden: ["Het verhoogde achterdek, waar de stuurman zat en waar een kussen lag om op te zitten", "De ruimte onder het dek, waar de lading werd bewaard", "Een net dat achterin was opgehangen om op te liggen", "De voorplecht, waar het droogst was"],
                correct: "Het verhoogde achterdek, waar de stuurman zat en waar een kussen lag om op te zitten",
                bijbelplaats: "Marcus 4:38",
                uitleg: "In 1986 werd in het meer van Galilea een vissersboot uit de tijd van Jezus gevonden, ruim acht meter lang. Zo'n boot had achterin een klein dek waar de stuurman zat; daar lag vermoedelijk ook het kussen. Volgens Papias, een bisschop uit de tweede eeuw, schreef Marcus op wat Petrus vertelde. Zo'n klein detail als dat kussen kan goed afkomstig zijn van iemand die er zelf bij was."
            },
            {
                vraag: "Op het meer van Galilea stak plotseling een zware storm op. Hoe kon dat zo snel gaan?",
                antwoorden: ["Het meer ligt diep tussen de heuvels, en koude wind valt daar ineens naar beneden", "Er lopen warme bronnen onder het meer die het water doen koken", "Het meer staat in verbinding met de zee, waardoor er vloedgolven komen", "De storm kwam altijd rond dezelfde tijd van het jaar"],
                correct: "Het meer ligt diep tussen de heuvels, en koude wind valt daar ineens naar beneden",
                bijbelplaats: "Marcus 4:37",
                uitleg: "Het meer van Galilea ligt ruim tweehonderd meter onder zeeniveau, in een kom tussen hoge heuvels, en boven het water is de lucht vaak warm. Koude lucht is zwaarder dan warme. Komt er vanaf de hoogvlakten eromheen koelere lucht aan, dan stroomt die als een waterval de kom in en jaagt het water op. Zo kan een spiegelglad meer in korte tijd veranderen in een woeste watervlakte met hoge golven."
            },
            {
                vraag: "Vier mannen braken het dak open om een verlamde bij Jezus te brengen. Hoe kon dat zomaar?",
                antwoorden: ["Daken waren plat, van balken met takken en aangestampte leem ertussen", "Daken waren van dunne planken die je opzij kon schuiven", "Er zat altijd een luik in, om lucht binnen te laten", "Het huis was nog in aanbouw en had nog geen echt dak"],
                correct: "Daken waren plat, van balken met takken en aangestampte leem ertussen",
                bijbelplaats: "Marcus 2:4",
                uitleg: "Een gewoon huis had meestal een plat dak van houten balken, met daaroverheen riet, takken en een laag aangestampte leem. Je kwam er via een trap aan de buitenkant, en je gebruikte het dak om te slapen in de zomer of om vruchten te drogen. Zo'n dak openbreken was flink werk, maar het kon, en daarna kon het weer worden hersteld. Jezus zag in wat de vier mannen deden hoeveel vertrouwen ze hadden."
            },
            {
                vraag: "In de tempel joeg Jezus de geldwisselaars weg. Wat deden die daar?",
                antwoorden: ["Zij wisselden geld om in de munt voor de tempelbelasting", "Zij leenden geld uit aan pelgrims die te weinig hadden meegenomen", "Zij bewaarden het geld van rijke families in de tempelkluis", "Zij telden de opbrengst van de offerkisten"],
                correct: "Zij wisselden geld om in de munt voor de tempelbelasting",
                bijbelplaats: "Marcus 11:15 · Exodus 30:13",
                uitleg: "Pelgrims kwamen uit het hele Romeinse Rijk naar Jeruzalem, met allerlei munten op zak. Volgens de Joodse voorschriften moest de tempelbelasting met zilvergeld uit de stad Tyrus betaald worden. Vaak hoor je dat Romeinse munten niet mochten omdat de keizer erop stond, maar op de munten uit Tyrus stond zelf een heidense god. Het ging dus om het zuivere zilver, niet om het plaatje."
            },
            {
                vraag: "Jezus zegt dat de tempel een huis van gebed moet zijn voor alle volken. In welk deel van de tempel stonden de handelaars?",
                antwoorden: ["In het buitenste plein, het enige deel waar niet-Joden mochten komen", "In het heiligdom zelf, vlak bij het altaar", "In de zuilengang van de hogepriester", "Op het dak, waar veel ruimte was"],
                correct: "In het buitenste plein, het enige deel waar niet-Joden mochten komen",
                bijbelplaats: "Marcus 11:17",
                uitleg: "Marcus noemt de plek zelf niet, maar de handel vond plaats op het grote buitenste plein van de tempel. Dat was het enige deel waar ook niet-Joden mochten komen om te bidden. Daarom zegt Jezus dat de tempel een huis van gebed moet zijn voor alle volken: juist hún plek was een markt geworden."
            },
            {
                vraag: "Een niet-Joodse vrouw vroeg Jezus haar dochter te genezen. Zij zei dat zelfs de honden onder de tafel de kruimels eten. Wat bedoelde ze daarmee?",
                antwoorden: ["Ook wie niet aan tafel zit, mag iets van de overvloed krijgen", "Honden waren heilige dieren en mochten meeëten", "Ze had zelf honger en vroeg om eten", "Het eten dat viel, was niet meer rein en werd weggegooid"],
                correct: "Ook wie niet aan tafel zit, mag iets van de overvloed krijgen",
                bijbelplaats: "Marcus 7:28"
            },
            {
                vraag: "De hogepriester scheurde zijn kleren toen hij Jezus hoorde. Wat betekende dat gebaar?",
                antwoorden: ["Dat hij vond dat Jezus God had gelasterd: een teken van diepe verontwaardiging", "Dat hij zijn ambt neerlegde en wegging", "Dat hij het te warm had in de rechtszaal", "Dat hij de wet niet langer wilde volgen"],
                correct: "Dat hij vond dat Jezus God had gelasterd: een teken van diepe verontwaardiging",
                bijbelplaats: "Marcus 14:63-64"
            },
            {
                vraag: "Aan het kruis kreeg Jezus zure wijn aangeboden op een spons. Wat was dat voor drank?",
                antwoorden: ["Goedkope wijn met water, die de soldaten zelf dronken tegen de dorst", "Wijn die bedorven was en daarom werd weggegooid", "Wijn uit de tempel, die alleen de priesters mochten drinken", "Een dure wijn die een rijke voorbijganger had meegebracht"],
                correct: "Goedkope wijn met water, die de soldaten zelf dronken tegen de dorst",
                bijbelplaats: "Marcus 15:23, 36",
                uitleg: "Soldaten dronken posca, verdunde wijn die zuur smaakte maar goed de dorst leste. Marcus vertelt dat iemand een spons in die zure wijn doopte en Jezus te drinken gaf. Eerder had Jezus wijn met mirre geweigerd. Waarom die werd aangeboden, zegt Marcus niet; vaak wordt gedacht dat hij de pijn moest verzachten."
            }
        ]
    },
    // Lucas — vragenpool (61 vragen: beginner 12, advanced 17, expert 32)
    "Lucas": {
        beginner: [
            {
                vraag: "Welke engel kondigde aan Maria aan dat zij de moeder van Jezus zou worden?",
                antwoorden: ["Michaël", "Gabriël", "Rafaël", "Uriël"],
                correct: "Gabriël",
                bijbelplaats: "Lucas 1:26-28"
            },
            {
                vraag: "Een oude priester kreeg te horen dat hij en zijn vrouw nog een zoon zouden krijgen: Johannes de Doper. Hoe heette die priester?",
                antwoorden: ["Zacharias", "Simeon", "Eli", "Aäron"],
                correct: "Zacharias",
                bijbelplaats: "Lucas 1:5-13"
            },
            {
                vraag: "Hoe heette de moeder van Johannes de Doper, een familielid van Maria?",
                antwoorden: ["Marta", "Hanna", "Elisabet", "Salome"],
                correct: "Elisabet",
                bijbelplaats: "Lucas 1:13, 36"
            },
            {
                vraag: "Lucas vertelt waarom Jozef en Maria naar Betlehem moesten reizen. Wat was de reden?",
                antwoorden: ["Voor een bruiloft", "Voor een volkstelling die keizer Augustus had bevolen", "Op vakantie", "Voor het grote jaarlijkse feest in de tempel van Jeruzalem"],
                correct: "Voor een volkstelling die keizer Augustus had bevolen",
                bijbelplaats: "Lucas 2:1-5"
            },
            {
                vraag: "Waarin werd het pasgeboren kindje Jezus gelegd?",
                antwoorden: ["In een mand van gevlochten riet", "Op een zacht bed in de herberg", "In een voederbak", "In een mooi versierd houten wiegje"],
                correct: "In een voederbak",
                bijbelplaats: "Lucas 2:7",
                uitleg: "In oudere bijbels heet zo'n voederbak een kribbe. Het was een stenen of houten bak waar de dieren uit aten. Lucas vertelt er meteen bij waarom Jezus daarin lag: er was voor hen geen plaats in het gastenverblijf."
            },
            {
                vraag: "Aan wie verschenen de engelen om als eersten te vertellen dat Jezus geboren was?",
                antwoorden: ["Aan de soldaten die de weg bewaakten", "Aan priesters in de tempel van Jeruzalem", "Aan herders in het veld", "Aan vissers aan de oever van een meer"],
                correct: "Aan herders in het veld",
                bijbelplaats: "Lucas 2:8-14"
            },
            {
                vraag: "Wat deed Jezus toen Hij twaalf jaar oud was en Zijn ouders Hem na drie dagen zoeken terugvonden in Jeruzalem?",
                antwoorden: ["Hij hielp op de markt een koopman met het verkopen van zijn waren", "Hij zat in de tempel tussen de leraren, Hij luisterde en stelde vragen", "Hij hielp de tempeldienaren met het schoonmaken van de voorhof", "Hij speelde bij de stadspoort met kinderen die Hij onderweg had leren kennen"],
                correct: "Hij zat in de tempel tussen de leraren, Hij luisterde en stelde vragen",
                bijbelplaats: "Lucas 2:41-47"
            },
            {
                vraag: "Wat gebeurde er toen Simon (Petrus) op aanwijzing van Jezus zijn netten uitwierp na een nacht zonder vangst?",
                antwoorden: ["Ze vingen weer helemaal niets, precies zoals de hele nacht ervoor", "Ze vingen zoveel vissen dat de netten dreigden te scheuren", "Ze vingen alleen kleine visjes", "Ze vingen één heel grote vis"],
                correct: "Ze vingen zoveel vissen dat de netten dreigden te scheuren",
                bijbelplaats: "Lucas 5:1-7"
            },
            {
                vraag: "Welke gelijkenis vertelde Jezus over een reiziger die door rovers werd overvallen, en over wie hem uiteindelijk hielp?",
                antwoorden: ["De verloren zoon", "De barmhartige Samaritaan", "De rijke man en Lazarus", "De zaaier"],
                correct: "De barmhartige Samaritaan",
                bijbelplaats: "Lucas 10:30-37"
            },
            {
                vraag: "Jezus kwam op bezoek bij twee zussen. De een had het druk met het bedienen van de gasten, de ander zat aan Zijn voeten te luisteren. Hoe heetten ze?",
                antwoorden: ["Lea en Rachel", "Marta en Maria", "Hanna en Naomi", "Mirjam en Sara"],
                correct: "Marta en Maria",
                bijbelplaats: "Lucas 10:38-42"
            },
            {
                vraag: 'Jezus vertelde vaak een "gelijkenis". Wat is dat?',
                antwoorden: ["Een kort verhaal om iets belangrijks mee uit te leggen", "Een lang lied dat je samen in de tempel hoort te zingen", "Een gebed dat je elke dag hardop uitspreekt", "Een regel waar iedereen zich aan moet houden"],
                correct: "Een kort verhaal om iets belangrijks mee uit te leggen",
                bijbelplaats: "Lucas 15:3"
            },
            {
                vraag: "Wat liet de vader doen toen de verloren zoon thuiskwam?",
                antwoorden: ["Hij nam hem aan als knecht, zoals de zoon van plan was te vragen", "Hij liet het gemeste kalf slachten en hield een feestmaal", "Hij gaf iedereen de opdracht om hem te negeren", "Hij stuurde hem terug waar hij vandaan gekomen was"],
                correct: "Hij liet het gemeste kalf slachten en hield een feestmaal",
                bijbelplaats: "Lucas 15:23"
            }
        ],
        advanced: [
            {
                vraag: "Hoe heette de oude man in de tempel die het kindje Jezus in zijn armen nam en God prees?",
                antwoorden: ["Zacharias", "Simeon", "Mozes", "Aäron"],
                correct: "Simeon",
                bijbelplaats: "Lucas 2:25-32"
            },
            {
                vraag: "Welke gelijkenis vertelde Jezus over een jongen die zijn erfdeel opeiste, alles uitgaf in een ver land en bij de varkens terechtkwam?",
                antwoorden: ["De verloren zoon", "De barmhartige Samaritaan", "De rijke dwaas", "De talenten"],
                correct: "De verloren zoon",
                bijbelplaats: "Lucas 15:11-32"
            },
            {
                vraag: "In de gelijkenis van de verloren zoon: wat deed de vader toen hij zijn zoon in de verte zag aankomen?",
                antwoorden: ["Hij weigerde hem binnen te laten", "Hij rende hem tegemoet, omhelsde hem en kuste hem", "Hij vroeg eerst waar al het geld was gebleven", "Hij stuurde hem weg, want zijn kans had hij gehad"],
                correct: "Hij rende hem tegemoet, omhelsde hem en kuste hem",
                bijbelplaats: "Lucas 15:20"
            },
            {
                vraag: "Hoe reageerde de oudste broer toen hij hoorde dat zijn jongere broer was teruggekomen?",
                antwoorden: ["Hij was blij", "Hij was boos en wilde niet naar binnen gaan", "Hij was verbaasd en kon niet geloven dat hij terug was", "Hij pakte zijn spullen en vertrok, want als hij terugkwam zou hij vast net zo'n onthaal krijgen"],
                correct: "Hij was boos en wilde niet naar binnen gaan",
                bijbelplaats: "Lucas 15:28"
            },
            {
                vraag: "Hoe heette de kleine tollenaar die in een boom klom om Jezus te kunnen zien?",
                antwoorden: ["Bartimeüs", "Zacheüs", "Levi", "Nikodemus"],
                correct: "Zacheüs",
                bijbelplaats: "Lucas 19:1-4"
            },
            {
                vraag: "Wat deed Zacheüs toen Jezus bij hem te gast was?",
                antwoorden: ["Hij beloofde de helft van zijn bezit aan de armen te geven en vier keer terug te betalen aan wie hij had afgeperst", "Hij beloofde plechtig beterschap, maar hield stiekem toch al zijn afgeperste geld gewoon voor zichzelf", "Hij gaf alles wat hij had weg aan anderen", "Hij stopte met zijn werk en werd priester in de tempel"],
                correct: "Hij beloofde de helft van zijn bezit aan de armen te geven en vier keer terug te betalen aan wie hij had afgeperst",
                bijbelplaats: "Lucas 19:8"
            },
            {
                vraag: "Wat zei Jezus tegen de misdadiger die naast Hem was gekruisigd en Hem vroeg aan Hem te denken wanneer Hij in Zijn koninkrijk kwam?",
                antwoorden: ["Vandaag zul je met Mij in het paradijs zijn", "Je krijgt wat je verdiend hebt", "Vraag het straks maar aan God zelf, niet aan Mij", "Daar kan Ik nu niets meer aan doen"],
                correct: "Vandaag zul je met Mij in het paradijs zijn",
                bijbelplaats: "Lucas 23:43"
            },
            {
                vraag: "Wat gebeurde er toen twee leerlingen na de opstanding op weg waren naar het dorp Emmaüs?",
                antwoorden: ["Ze zagen in de verte twee engelen die hun de weg naar huis wezen", "Jezus zelf kwam met hen meelopen, maar ze herkenden Hem pas toen Hij het brood brak", "Ze raakten verdwaald in het donker en kwamen nooit in Emmaüs aan", "Ze kwamen onderweg Petrus tegen, die hun alles vertelde"],
                correct: "Jezus zelf kwam met hen meelopen, maar ze herkenden Hem pas toen Hij het brood brak",
                bijbelplaats: "Lucas 24:13-31"
            },
            {
                vraag: "In de gelijkenis van de barmhartige Samaritaan: wie kwamen er als eerste langs de gewonde man, maar hielpen hem niet?",
                antwoorden: ["Een priester en een leviet", "Een koning en een soldaat", "Een tollenaar en een visser", "Twee herders"],
                correct: "Een priester en een leviet",
                bijbelplaats: "Lucas 10:31-32"
            },
            {
                vraag: "Uit Zijn vele leerlingen koos Jezus een kleinere, bijzondere groep die Hij eropuit stuurde. Hoe noemde Hij die?",
                antwoorden: ["Apostelen", "Profeten", "Schriftgeleerden", "Farizeeën"],
                correct: "Apostelen",
                bijbelplaats: "Lucas 6:13"
            },
            {
                vraag: "Wat was een synagoge?",
                antwoorden: ["Het gebouw waar Joodse mensen samenkwamen om te bidden en uit de heilige boeken te leren", "De grote tempel in Jeruzalem waar de priesters elke dag opnieuw de dieren aan God offerden", "De grote markt waar handelaren verkochten", "Het huis waar de hogepriester offerde"],
                correct: "Het gebouw waar Joodse mensen samenkwamen om te bidden en uit de heilige boeken te leren",
                bijbelplaats: "Lucas 4:16"
            },
            {
                vraag: "Wat vierden de Joden met het feest Pesach, het Joodse paasfeest?",
                antwoorden: ["De bevrijding uit de slavernij in Egypte", "De inwijding van de tempel door de Makkabeeën", "De bouw van de tempel", "De overwinning van koning David op de reus Goliat"],
                correct: "De bevrijding uit de slavernij in Egypte",
                bijbelplaats: "Lucas 22:1 · Exodus 12:17"
            },
            {
                vraag: 'Iets verkeerds doen heet in de Bijbel zonde. Met welk beeld wordt het Griekse woord daarvoor vaak uitgelegd?',
                antwoorden: ["Je doel missen, zoals een pijl die net naast de roos schiet", "Verliezen, zoals een speler die de wedstrijd niet wint", "Iets verstoppen, zoals een schat die niemand meer mag vinden", "Iets kapotmaken, zoals een brief die je verscheurt"],
                correct: "Je doel missen, zoals een pijl die net naast de roos schiet",
                bijbelplaats: "Lucas 15:18"
            },
            {
                vraag: "De arme weduwe gaf twee lepta, de allerkleinste muntjes die er bestonden. Hoeveel was dat samen ongeveer in geld van nu?",
                antwoorden: ["Ongeveer twee tot drie euro", "Ongeveer 100 euro", "Een dagloon (150-200 euro)", "Ongeveer 20 euro"],
                correct: "Ongeveer twee tot drie euro",
                bijbelplaats: "Lucas 21:1-4",
                uitleg: "Er gingen 128 lepta in één denarie, en een denarie was ongeveer het loon voor een dag werken. Twee lepta waren dus zo'n 1/64 van een dagloon: twee à drie euro. Hoe het andere geld van toen zich daartoe verhoudt, lees je in Ontdekken bij Geld, onder Grieks geld."
            },
            {
                vraag: "In de synagoge van Nazaret kreeg Jezus de boekrol van Jesaja aangereikt. Hoe las men die?",
                antwoorden: ["Je rolde hem met twee handen open tot je de goede plek had, en las staand voor", "Je sloeg hem open op de juiste bladzijde, zoals bij een boek", "De voorlezer kreeg de tekst voorgezegd en herhaalde die", "Men las nooit voor: de tekst werd uit het hoofd opgezegd"],
                correct: "Je rolde hem met twee handen open tot je de goede plek had, en las staand voor",
                bijbelplaats: "Lucas 4:16-20",
                uitleg: "Een boekrol was een lange strook perkament of papyrus die werd opgerold. Om iets terug te vinden rolde je met de ene hand op en met de andere af, tot je bij de goede plek was — bladzijden om te zoeken waren er niet. De grote Jesajarol die bij de Dode Zee werd gevonden, is ruim zeven meter lang. Voorlezen deed je staand, uit eerbied voor de tekst; daarna ging je zitten om uit te leggen.\n\nLucas vertelt precies dat: Jezus stond op om te lezen, rolde de boekrol op en ging zitten — en pas toen begon Hij te spreken."
            },
            {
                vraag: "Dat juist een Samaritaan de gewonde man hielp, was voor de toehoorders schokkend. Waarom vonden zij dat zo verrassend?",
                antwoorden: ["Joden en Samaritanen gingen al eeuwen niet met elkaar om en wantrouwden elkaar diep", "Samaritanen waren rovers, dus men verwachtte hier het tegenovergestelde", "Samaritanen mochten volgens de wet geen gewonden aanraken", "Samaritanen waren Romeinse soldaten in dienst van de bezetter"],
                correct: "Joden en Samaritanen gingen al eeuwen niet met elkaar om en wantrouwden elkaar diep",
                bijbelplaats: "Lucas 10:33 · Johannes 4:9",
                uitleg: "De Samaritanen waren verwanten van de Joden, met dezelfde eerste vijf bijbelboeken. Maar ze aanbaden God op de berg Gerizim in plaats van in Jeruzalem, en dat verschil liep hoog op — ruim een eeuw voor Jezus' geboorte liet de Joodse vorst Johannes Hyrkanus zelfs de Samaritaanse tempel verwoesten. Johannes schrijft dan ook dat Joden niet met Samaritanen omgingen (Johannes 4:9).\n\nDat maakt de gelijkenis scherp: de priester en de leviet horen erbij, en juist de buitenstaander doet wat nodig is."
            },
            {
                vraag: "In de gelijkenis van de farizeeër en de tollenaar zegt de farizeeër dat hij tienden geeft van alles wat hij binnenkrijgt. Wat zijn tienden?",
                antwoorden: ["Een tiende deel van je oogst of inkomen, bestemd voor God en de tempel", "Tien munten die je jaarlijks moest betalen", "De tiende dag van elke maand, die je apart hield", "De tien geboden die je uit je hoofd leerde"],
                correct: "Een tiende deel van je oogst of inkomen, bestemd voor God en de tempel",
                bijbelplaats: "Lucas 18:12; 11:42 · Deuteronomium 14:28-29",
                uitleg: "Een tiende deel van de oogst was bestemd voor de levieten. Zij verzorgden de dienst in de tempel en hadden als enige stam geen eigen land gekregen, dus dit was hun inkomen. De levieten gaven daar zelf weer een tiende deel van door aan de priesters. Daarnaast was er elke drie jaar een tiende voor de levieten en voor de vreemdelingen, de wezen en de weduwen.\n\nDe farizeeër uit de gelijkenis gaf van al zijn inkomsten een tiende. Elders zegt Jezus dat de farizeeën zelfs van de kruiden in hun tuin een tiende gaven (Lucas 11:42)."
            }
        ],
        expert: [
            {
                vraag: "Lucas begint zijn evangelie met een paar zinnen aan een man die Theofilus heet. Daarin legt hij uit waarom hij dit boek schreef. Wat noemt hij als reden?",
                antwoorden: ["Dat Theofilus zeker zou weten dat wat hij geleerd had betrouwbaar is", "Dat Lucas zelf alles met eigen ogen had gezien", "Dat Theofilus het boek zou voorlezen in de tempel", "Dat Theofilus zelf ook een evangelie zou schrijven"],
                correct: "Dat Theofilus zeker zou weten dat wat hij geleerd had betrouwbaar is",
                bijbelplaats: "Lucas 1:1-4"
            },
            {
                vraag: "Hoe heet de beroemde lofzang van Maria, waarin zij God prijst nadat de engel haar de geboorte van Jezus had aangekondigd?",
                antwoorden: ["Het Benedictus", "Het Magnificat", "Het Nunc Dimittis", "Het Gloria"],
                correct: "Het Magnificat",
                bijbelplaats: "Lucas 1:46-55"
            },
            {
                vraag: "Hoe heet de lofzang van Zacharias, die hij uitsprak toen hij na de geboorte van zijn zoon Johannes weer kon spreken?",
                antwoorden: ["Het Benedictus", "Het Magnificat", "Het Te Deum", "Het Sanctus"],
                correct: "Het Benedictus",
                bijbelplaats: "Lucas 1:67-79"
            },
            {
                vraag: "Hoe heet de lofzang van Simeon, die hij uitsprak toen hij het kindje Jezus in zijn armen had?",
                antwoorden: ["Het Magnificat", "Het Benedictus", "Het Nunc Dimittis", "Het Te Deum"],
                correct: "Het Nunc Dimittis",
                bijbelplaats: "Lucas 2:29-32"
            },
            {
                vraag: "Wat overkwam Zacharias toen hij de engel Gabriël niet geloofde over de geboorte van zijn zoon?",
                antwoorden: ["Hij werd blind tot de dag dat zijn zoon werd geboren", "Hij kon niet meer spreken tot zijn zoon geboren was en Johannes werd genoemd", "Hij viel flauw van schrik en moest de tempel uit gedragen worden", "Hij kon een jaar lang de tempel niet meer in"],
                correct: "Hij kon niet meer spreken tot zijn zoon geboren was en Johannes werd genoemd",
                bijbelplaats: "Lucas 1:18-22, 57-64"
            },
            {
                vraag: "Johannes de Doper wordt \"een stem die roept in de woestijn\" genoemd. Van welke profeet komen die woorden?",
                antwoorden: ["Mozes", "Jesaja", "Daniël", "Elia"],
                correct: "Jesaja",
                bijbelplaats: "Lucas 3:4-6"
            },
            {
                vraag: "Het geslachtsregister in Lucas gaat verder terug dan dat in Matteüs. Tot wie gaat het terug?",
                antwoorden: ["Tot Abraham", "Tot David", "Tot Adam", "Tot Noach"],
                correct: "Tot Adam",
                bijbelplaats: "Lucas 3:23-38"
            },
            {
                vraag: "Jezus stuurde tweeënzeventig leerlingen twee aan twee voor Zich uit — in sommige bijbels staat zeventig. Wat moesten zij onderweg doen?",
                antwoorden: ["Vooruitgaan naar elke stad waar Jezus nog zou komen, zieken genezen en Gods koninkrijk aankondigen", "Een lijst maken van alle zieken, zodat Jezus later bij hen langs kon gaan", "In elke synagoge de boekrol van Jesaja voorlezen, zoals Jezus in Nazaret had gedaan", "Van huis tot huis trekken en in elke stad bij zo veel mogelijk gezinnen aan tafel gaan"],
                correct: "Vooruitgaan naar elke stad waar Jezus nog zou komen, zieken genezen en Gods koninkrijk aankondigen",
                bijbelplaats: "Lucas 10:1-9",
                uitleg: "Het verschil zit in één woord. In het Grieks staat er <span class='grieks'>ἑβδομήκοντα</span> (hebdomēkonta), \"zeventig\", en in een deel van de handschriften staat daar <span class='grieks'>δύο</span> (duo) achter: \"twee\". De twee beroemdste oude bijbelhandschriften zijn het er niet over eens: in de Codex Vaticanus staat tweeënzeventig, in de Codex Sinaïticus zeventig. Allebei zijn ze in de vierde eeuw met de hand geschreven, en allebei bestaan ze nog steeds.\n\nModerne Griekse tekstuitgaven kiezen meestal tweeënzeventig, maar zetten het woord \"twee\" tussen haken: welk getal Lucas zelf schreef, weet niemand zeker.\n\nBeide getallen doen denken aan het Oude Testament: in de oude Griekse vertaling van Genesis 10 telt de lijst van volken op aarde er tweeënzeventig, en Mozes koos zeventig oudsten uit."
            },
            {
                vraag: "Hoe heette de bedelaar in de gelijkenis over de rijke man, die in de schoot van Abraham terechtkwam?",
                antwoorden: ["Bartimeüs", "Lazarus", "Zacheüs", "Simeon"],
                correct: "Lazarus",
                bijbelplaats: "Lucas 16:20"
            },
            {
                vraag: "Hoeveel melaatsen genas Jezus tegelijk, waarvan er maar één terugkwam om God te danken?",
                antwoorden: ["5", "7", "10", "12"],
                correct: "10",
                bijbelplaats: "Lucas 17:11-19"
            },
            {
                vraag: "Hoeveel geld gaf de barmhartige Samaritaan aan de waard om voor de gewonde man te zorgen?",
                antwoorden: ["Eén denarie", "Twee denarie", "Tien denarie", "Honderd denarie"],
                correct: "Twee denarie",
                bijbelplaats: "Lucas 10:35"
            },
            {
                vraag: "In de gelijkenis van de ponden geeft een edelman zijn dienaren geld om mee te handelen. Welke geldmaat deelde hij uit?",
                antwoorden: ["Een talent", "Een pond (mina)", "Een denarie", "Een sikkel"],
                correct: "Een pond (mina)",
                bijbelplaats: "Lucas 19:13"
            },
            {
                vraag: "Hoe ver lag het dorp Emmaüs van Jeruzalem?",
                antwoorden: ["Tien stadiën", "Zestig stadiën", "Honderd stadiën", "Tweehonderd stadiën"],
                correct: "Zestig stadiën",
                bijbelplaats: "Lucas 24:13",
                uitleg: "Zestig stadiën is ruim elf kilometer — een wandeling van zo'n twee tot drie uur. Dat verklaart waarom de twee leerlingen onderweg alle tijd hadden om met hun onbekende reisgenoot te praten. In Emmaüs drongen ze aan dat Hij bleef, want het werd al avond. Toch liepen ze, toen ze Jezus hadden herkend, meteen dezelfde weg terug naar Jeruzalem. Welk dorp Emmaüs precies was, weet niemand zeker; er zijn meerdere plaatsen die er aanspraak op maken."
            },
            {
                vraag: "Een edelman deelt in een gelijkenis geldmaten uit aan zijn dienaren. Hoeveel daglonen was zo'n geldmaat waard?",
                antwoorden: ["Ongeveer 100 daglonen", "Ongeveer 6000 daglonen", "Eén dagloon", "Ongeveer 1000 daglonen"],
                correct: "Ongeveer 100 daglonen",
                bijbelplaats: "Lucas 19:13"
            },
            {
                vraag: "Een \"stadie\" was een afstandsmaat. Ongeveer hoe lang was één stadie?",
                antwoorden: ["Ongeveer 10 meter", "Ongeveer 185 meter", "Ongeveer 1 kilometer", "Ongeveer 5 kilometer"],
                correct: "Ongeveer 185 meter",
                bijbelplaats: "Lucas 24:13",
                uitleg: "Een stadie was ongeveer 185 meter; de precieze lengte verschilde per plaats. Het Griekse woord is stadion, en daar komt ons woord voor het sportveld vandaan: de hardloopbaan in een Grieks stadion was één stadie lang — in Olympia ruim 192 meter. In Nederlandse bijbels staat het meervoud stadiën. Ook het woord stadium komt ervan: zo heette de renbaan in het Latijn. Later ging het \"fase\" betekenen, zoals in \"een vroeg stadium\" — een afstand is het dan niet meer."
            },
            {
                vraag: "In de gelijkenis van de onrechtvaardige rentmeester was iemand honderd vat olie schuldig. Ongeveer hoeveel liter ging er in één vat?",
                antwoorden: ["Ongeveer 1 liter", "Ongeveer 22 liter", "Ongeveer 100 liter", "Ongeveer 1000 liter"],
                correct: "Ongeveer 22 liter",
                bijbelplaats: "Lucas 16:6",
                uitleg: "In het Grieks heet deze maat <span class='grieks'>βάτος</span> (batos), naar de Hebreeuwse maat bat. Eén vat was volgens de meeste schattingen ongeveer 22 liter, zo'n twee volle emmers; sommige geleerden komen hoger uit. Honderd vat olie is dus ruim tweeduizend liter — en tien van die vaten samen vormden één kor."
            },
            {
                vraag: "In de gelijkenis van de onrechtvaardige rentmeester was iemand honderd zakken tarwe schuldig. Hoeveel ging er ongeveer in één zak?",
                antwoorden: ["Ongeveer 220 liter", "Ongeveer 22 liter", "Ongeveer 50 liter", "Ongeveer 2200 liter"],
                correct: "Ongeveer 220 liter",
                bijbelplaats: "Lucas 16:7",
                uitleg: "In het Grieks staat er <span class='grieks'>κόρος</span> (koros), een oude Hebreeuwse maat. In nieuwere Nederlandse bijbels staat \"zakken\", in de Statenvertaling \"mudden\". Maar het was geen zak zoals wij die kennen: één kor was volgens de meeste schattingen ongeveer 220 liter. Omdat tussen de korrels lucht zit, weegt dat zo'n 170 kilo tarwe. Honderd van die zakken is dus ruim zeventien ton graan — een enorme schuld."
            },
            {
                vraag: "Bij het Laatste Avondmaal sprak Jezus over een bijzondere afspraak tussen God en de mensen. Hoe noemde Hij die?",
                antwoorden: ["Het nieuwe verbond", "De grote belofte", "De heilige wet", "Het laatste gebod"],
                correct: "Het nieuwe verbond",
                bijbelplaats: "Lucas 22:20"
            },
            {
                vraag: "Toen Jozef en Maria Jezus naar de tempel brachten, offerden zij duiven. Wat zegt dat over hen?",
                antwoorden: ["Dat zij arm waren, want duiven waren het offer voor wie geen lam kon betalen", "Dat zij uit een priesterfamilie kwamen en daarom duiven moesten offeren", "Dat zij een lange reis hadden gemaakt en geen lam konden meenemen", "Dat het lente was, want duiven werden alleen in het voorjaar geofferd"],
                correct: "Dat zij arm waren, want duiven waren het offer voor wie geen lam kon betalen",
                bijbelplaats: "Lucas 2:24 · Leviticus 12:8"
            },
            {
                vraag: "Zacharias was priester en moest het reukoffer brengen in de tempel. Wat deed hij daarbij?",
                antwoorden: ["Hij verbrandde wierook op een altaar, terwijl het volk buiten stond te bidden", "Hij slachtte een lam en legde het op het brandofferaltaar", "Hij schreef de namen op van iedereen die die dag een offer had gebracht", "Hij waste de heilige voorwerpen met water uit het bekken"],
                correct: "Hij verbrandde wierook op een altaar, terwijl het volk buiten stond te bidden",
                bijbelplaats: "Lucas 1:8-11"
            },
            {
                vraag: "De barmhartige Samaritaan goot olie en wijn op de wonden van de gewonde man. Waarom deed hij dat?",
                antwoorden: ["Dat was de gewone manier om een wond te verzorgen: wijn reinigt, olie verzacht", "Het was een gebed in daden: olie stond voor God, wijn voor het leven", "Het was alles wat hij bij zich had en het was beter dan niets", "Het hoorde bij de gastvrijheid: zo begroette je iemand die je meenam"],
                correct: "Dat was de gewone manier om een wond te verzorgen: wijn reinigt, olie verzacht",
                bijbelplaats: "Lucas 10:34"
            },
            {
                vraag: "Lucas noemt Herodes \"tetrarch\" van Galilea. Wat betekent dat woord?",
                antwoorden: ["Bestuurder over een deel van een verdeeld rijk, lager in rang dan een koning", "Opperbevelhebber van het Romeinse leger in een provincie, benoemd door de keizer zelf", "Hogepriester die de tempeldienst in Jeruzalem leidde", "Rechter in de Hoge Raad, de hoogste Joodse rechtbank"],
                correct: "Bestuurder over een deel van een verdeeld rijk, lager in rang dan een koning",
                bijbelplaats: "Lucas 3:1-2",
                uitleg: "Toen Herodes de Grote stierf, verdeelde keizer Augustus zijn rijk onder drie zonen. Geen van hen kreeg de titel koning: Archelaüs werd etnarch, \"heerser over een volk\", en Antipas en Filippus werden tetrarch. Tetrarch betekent letterlijk heerser over een vierde deel, in het Nederlands viervorst. In de praktijk was het de titel voor een vorst van lagere rang dan een koning.\n\nIn de eerste twee verzen van hoofdstuk 3 noemt Lucas de keizer, de stadhouder, drie tetrarchen én twee hogepriesters — hij zet het verhaal daarmee heel precies op de kaart van de wereldgeschiedenis."
            },
            {
                vraag: "De Herodes die Jezus verhoorde, was niet dezelfde als de Herodes uit het kerstverhaal. Hoe zat dat?",
                antwoorden: ["De eerste was Herodes de Grote, de tweede zijn zoon Herodes Antipas", "Het was dezelfde man, maar hij was oud geworden", "Herodes was een titel en geen naam, net zoals keizer of farao", "De tweede was de kleinzoon van de eerste"],
                correct: "De eerste was Herodes de Grote, de tweede zijn zoon Herodes Antipas",
                bijbelplaats: "Lucas 23:7",
                uitleg: "Herodes de Grote regeerde toen Jezus geboren werd en stierf kort daarna. Zijn rijk werd verdeeld onder zijn zonen. Herodes Antipas kreeg Galilea — hij is degene die Johannes de Doper liet onthoofden en die Jezus verhoorde. Nog weer later komt in Handelingen een Herodes Agrippa voor, een kleinzoon. Er lopen dus drie verschillende Herodessen door het Nieuwe Testament."
            },
            {
                vraag: "In de gelijkenis van de farizeeër en de tollenaar zegt de farizeeër dat hij twee keer per week vast. Wat vroeg de wet eigenlijk?",
                antwoorden: ["Eén vastendag per jaar, op Grote Verzoendag", "Elke week één dag, op de sabbat", "Vasten tijdens de hele veertig dagen voor Pesach", "De wet zei er niets over"],
                correct: "Eén vastendag per jaar, op Grote Verzoendag",
                bijbelplaats: "Lucas 18:12 · Leviticus 16:29",
                uitleg: "De wet van Mozes schreef maar één dag per jaar voor waarop iedereen zich moest verootmoedigen: Grote Verzoendag (Leviticus 16). Het woord vasten staat daar niet, maar zo werd het wel begrepen: je at en dronk die dag niets. Twee keer per week vasten was iets wat vrome farizeeën zichzelf oplegden, bovenop wat gevraagd werd — en daar was deze farizeeër trots op. Veertig dagen vasten voor Pesach kende de wet niet. Het doet denken aan de christelijke veertigdagentijd voor Pasen, maar die ontstond pas eeuwen later."
            },
            {
                vraag: "Toen Jezus de vissers zag, waren zij hun netten aan het spoelen. Waarom deden zij dat?",
                antwoorden: ["Om wier, slib en vuil eruit te halen, zodat ze heel en bruikbaar bleven", "Om het zout eruit te spoelen na een nacht op het zoute meer", "Om te kijken of er nog vis in was blijven zitten", "Om de netten zwaarder te maken, zodat ze dieper zonken"],
                correct: "Om wier, slib en vuil eruit te halen, zodat ze heel en bruikbaar bleven",
                bijbelplaats: "Lucas 5:2"
            },
            {
                vraag: "Jezus zegt: wie de hand aan de ploeg slaat en omkijkt, is niet geschikt. Waarom is omkijken bij het ploegen een probleem?",
                antwoorden: ["De voor wordt meteen krom, want je duwt de ploeg zonder het te merken opzij", "De ossen slaan op hol als je ze niet aankijkt", "Je verliest het zaad dat je in je andere hand draagt", "Het is verboden om over je schouder te kijken op het land"],
                correct: "De voor wordt meteen krom, want je duwt de ploeg zonder het te merken opzij",
                bijbelplaats: "Lucas 9:62"
            },
            {
                vraag: "Jezus zegt tegen Simon dat de satan de leerlingen wil \"zeven als tarwe\". Wat gebeurt er bij het zeven?",
                antwoorden: ["Het graan wordt in een zeef flink heen en weer geschud, zodat het van steentjes en vuil wordt gescheiden", "Het graan wordt fijngemalen tussen twee stenen", "Het graan wordt in water gelegd zodat het bederf bovendrijft", "Het graan wordt geteld en in zakken verdeeld"],
                correct: "Het graan wordt in een zeef flink heen en weer geschud, zodat het van steentjes en vuil wordt gescheiden",
                bijbelplaats: "Lucas 22:31"
            },
            {
                vraag: "In de gelijkenis van het grote feestmaal zegt een van de genodigden dat hij vijf span ossen heeft gekocht. Wat is een span?",
                antwoorden: ["Twee ossen die samen onder één juk trekken", "Een os met een wagen erachter", "De hoeveelheid land die één os op een dag ploegt", "Het touw waarmee een os wordt vastgezet"],
                correct: "Twee ossen die samen onder één juk trekken",
                bijbelplaats: "Lucas 14:19"
            },
            {
                vraag: "De vader geeft zijn teruggekeerde zoon het beste kleed, een ring en sandalen. Wat betekende die ring?",
                antwoorden: ["Dat hij weer als zoon werd aangenomen, met eer en gezag in huis", "Dat hij verloofd was en snel zou trouwen", "Dat hij de oudste zoon was geworden en dus het grootste erfdeel kreeg", "Dat hij zijn schulden had afbetaald"],
                correct: "Dat hij weer als zoon werd aangenomen, met eer en gezag in huis",
                bijbelplaats: "Lucas 15:22",
                uitleg: "Alle drie de geschenken zeggen iets. Het beste kleed is het eregewaad dat je een gast van aanzien gaf. Een ring hoorde bij iemand met aanzien en gezag; denk aan de farao die Jozef zijn ring gaf (Genesis 41:42). Vaak wordt gedacht aan een zegelring, waarmee je namens de familie zaken kon doen. En sandalen hoorden bij wie thuis is — blootsvoets liep je als je rouwde, gevangen was of niets bezat.\n\nDe zoon had onderweg bedacht dat hij zou vragen om dagloner te mogen worden, iemand die voor loon werkt en verder niets is. Maar dat zegt hij niet meer: zijn vader geeft hem alles terug wat bij een zoon hoort."
            },
            {
                vraag: "De verloren zoon eindigt als varkenshoeder. Waarom is dat voor een Joodse toehoorder extra schrijnend?",
                antwoorden: ["Varkens golden als onreine dieren; voor een Joodse toehoorder was dit werk diep vernederend", "Varkenshoeders moesten dag en nacht buiten blijven, ook als het stormde", "Het was het slechtst betaalde werk dat er bestond", "Alleen kinderen deden dat werk, geen volwassen mannen"],
                correct: "Varkens golden als onreine dieren; voor een Joodse toehoorder was dit werk diep vernederend",
                bijbelplaats: "Lucas 15:15 · Leviticus 11:7"
            },
            {
                vraag: "In de gelijkenis van de verloren zoon had de jongen willen eten van de peulen die de varkens kregen. Wat waren dat?",
                antwoorden: ["De peulen van de johannesbroodboom, hard voer dat men aan vee gaf", "De schillen van gedroogde vijgen", "De doppen van noten die overbleven na het persen", "Restjes brood die van de tafel werden geveegd"],
                correct: "De peulen van de johannesbroodboom, hard voer dat men aan vee gaf",
                bijbelplaats: "Lucas 15:16"
            },
            {
                vraag: "Jezus zegt: als men jullie niet ontvangt, schud dan het stof van je voeten. Wat betekende dat?",
                antwoorden: ["Een duidelijk teken: we nemen niets van deze plaats met ons mee", "Een manier om te tonen dat je moe was van de reis", "Een gebruik om je sandalen te sparen op een lange weg", "Een zegen die je bij het weggaan achterliet"],
                correct: "Een duidelijk teken: we nemen niets van deze plaats met ons mee",
                bijbelplaats: "Lucas 9:5"
            }
        ]
    },
    // Johannes — vragenpool (66 vragen: beginner 16, advanced 18, expert 32)
    "Johannes": {
        beginner: [
            {
                vraag: "Hoe noemde Johannes de Doper Jezus toen hij Hem zag aankomen?",
                antwoorden: ["De koning der Joden", "Het Lam van God dat de zonde van de wereld wegneemt", "De grote profeet Elia, teruggekeerd uit de hemel", "De nieuwe rabbi uit Nazaret, over wie iedereen sprak"],
                correct: "Het Lam van God dat de zonde van de wereld wegneemt",
                bijbelplaats: "Johannes 1:29"
            },
            {
                vraag: "Bij welke gelegenheid veranderde Jezus water in wijn?",
                antwoorden: ["Op Zijn verjaardag", "Bij een bruiloft in Kana", "Bij een dienst in de synagoge", "Bij een feest in Jeruzalem"],
                correct: "Bij een bruiloft in Kana",
                bijbelplaats: "Johannes 2:1-11"
            },
            {
                vraag: "Jezus zat moe bij een waterput toen er iemand water kwam putten. Met wie raakte Hij daar in gesprek?",
                antwoorden: ["Een Samaritaanse vrouw", "Maria", "Marta", "De moeder van Johannes de Doper"],
                correct: "Een Samaritaanse vrouw",
                bijbelplaats: "Johannes 4:5-26"
            },
            {
                vraag: "Wat deed Jezus voor de man die al vanaf zijn geboorte blind was?",
                antwoorden: ["Hij luisterde naar wat de man te zeggen had", "Hij genas hem, zodat hij kon zien", "Hij zei dat zijn ouders iets verkeerds hadden gedaan", "Hij liep door"],
                correct: "Hij genas hem, zodat hij kon zien",
                bijbelplaats: "Johannes 9:1-7"
            },
            {
                vraag: "Van wie waren de vijf broden en twee vissen waarmee Jezus vijfduizend man te eten gaf?",
                antwoorden: ["Van een jongen", "Van een priester", "Van een visser", "Van Petrus"],
                correct: "Van een jongen",
                bijbelplaats: "Johannes 6:9-10"
            },
            {
                vraag: "Welke vriend van Jezus uit Betanië werd door Hem opgewekt, nadat hij al vier dagen in het graf lag?",
                antwoorden: ["Petrus", "Lazarus", "Johannes", "Nikodemus"],
                correct: "Lazarus",
                bijbelplaats: "Johannes 11:1-44",
                uitleg: "In het Nieuwe Testament komen twee mannen met de naam Lazarus voor, en ze hebben niets met elkaar te maken. Deze Lazarus heeft echt geleefd: hij was een vriend van Jezus, de broer van Marta en Maria uit Betanië. De andere Lazarus is een bedelaar in een gelijkenis die Jezus vertelt (Lucas 16:19-31). De naam is een vorm van Eleazar en betekent \"God heeft geholpen\". Het was in die tijd een veelvoorkomende naam."
            },
            {
                vraag: "Wat zagen de leerlingen Jezus doen toen zij 's avonds in de boot het meer overstaken?",
                antwoorden: ["Vissen vangen", "Over het water lopen", "Slapen aan de oever", "In een andere boot stappen"],
                correct: "Over het water lopen",
                bijbelplaats: "Johannes 6:16-21"
            },
            {
                vraag: "Welke leerling wilde eerst niet dat Jezus zijn voeten waste?",
                antwoorden: ["Judas", "Petrus", "Tomas", "Andreas"],
                correct: "Petrus",
                bijbelplaats: "Johannes 13:6-8"
            },
            {
                vraag: 'Wat is een "discipel"?',
                antwoorden: ["Een leerling die met zijn meester meetrok en van hem leerde", "Een priester in de tempel", "Een Romeinse soldaat", "Een dienaar die in de tempel het heilige vuur brandend hield"],
                correct: "Een leerling die met zijn meester meetrok en van hem leerde",
                bijbelplaats: "Johannes 1:35-40",
                uitleg: "Een discipel is een leerling die met zijn meester meetrekt en van hem leert. Niet alleen Jezus had discipelen: ook Johannes de Doper had ze. Twee van hen gingen met Jezus mee."
            },
            {
                vraag: 'Wat betekent het woord "opstanding"?',
                antwoorden: ["Weer levend worden na de dood", "Omhooggaan naar de hemel", "Een lange reis maken", "Een groot feest vieren"],
                correct: "Weer levend worden na de dood",
                bijbelplaats: "Johannes 11:25"
            },
            {
                vraag: "Wat was de tempel?",
                antwoorden: ["Het grote, heilige gebouw in Jeruzalem waar de mensen God vereerden", "Het grote paleis waar de koning van de Joden met zijn hele familie woonde", "De markt van Jeruzalem", "Een Romeins fort"],
                correct: "Het grote, heilige gebouw in Jeruzalem waar de mensen God vereerden",
                bijbelplaats: "Johannes 2:13-22"
            },
            {
                vraag: "Jezus zei: \"Ik ben de weg, de waarheid en ___.\" Wat hoort er op de open plek?",
                antwoorden: ["het leven", "het licht", "de liefde", "de vrede"],
                correct: "het leven",
                bijbelplaats: "Johannes 14:6"
            },
            {
                vraag: "Jezus noemde Zichzelf \"de goede ___\". Welk woord hoort op de open plek?",
                antwoorden: ["herder", "koning", "leraar", "visser"],
                correct: "herder",
                bijbelplaats: "Johannes 10:11"
            },
            {
                vraag: "Jezus zei: \"Ik ben het licht van de ___.\" Welk woord hoort op de open plek?",
                antwoorden: ["wereld", "hemel", "nacht", "zon"],
                correct: "wereld",
                bijbelplaats: "Johannes 8:12"
            },
            {
                vraag: "Jezus vergelijkt de mensen die bij Hem horen met dieren die hun herder volgen. Welke dieren zijn dat?",
                antwoorden: ["Schapen", "Geiten", "Koeien", "Duiven"],
                correct: "Schapen",
                bijbelplaats: "Johannes 10:27"
            },
            {
                vraag: "Wie kwam er 's nachts bij Jezus om met Hem te praten?",
                antwoorden: ["Petrus", "Nikodemus", "Natanaël", "Lazarus"],
                correct: "Nikodemus",
                bijbelplaats: "Johannes 3:1-2"
            }
        ],
        advanced: [
            {
                vraag: "Hoe begint het evangelie van Johannes?",
                antwoorden: ["Met de geboorte van Jezus", "Met de woorden \"In het begin was het Woord\"", "Met een geslachtsregister vanaf Abraham", "Met de vlucht van Jozef en Maria naar het land Egypte"],
                correct: "Met de woorden \"In het begin was het Woord\"",
                bijbelplaats: "Johannes 1:1"
            },
            {
                vraag: "Jezus spreekt met de Samaritaanse vrouw over \"levend water\". Wat belooft Hij aan wie daarvan drinkt?",
                antwoorden: ["Eeuwig leven", "Een lang leven op aarde", "Dat hij nooit meer water uit de put hoeft te halen", "Genezing van ziekten"],
                correct: "Eeuwig leven",
                bijbelplaats: "Johannes 4:13-15 · Jeremia 2:13",
                uitleg: "In het Grieks staat er hudōr zōn, \"levend water\", in het Hebreeuws van het Oude Testament majim chajiem. Daarmee bedoelde men stromend water uit een bron of een rivier: fris en altijd in beweging. Water uit een regenbak werd ook gedronken, maar het stond stil en kon muf worden. De profeet Jeremia noemt God zelfs \"de bron van levend water\".\n\nDaarom denkt de Samaritaanse vrouw eerst aan echt stromend water: dan hoeft ze niet meer elke dag naar de put te lopen (vers 15). Maar Jezus bedoelt iets anders: het leven dat Hij geeft en dat nooit opdroogt, het eeuwige leven."
            },
            {
                vraag: "Hoeveel mannen waren er bij de broodvermenigvuldiging?",
                antwoorden: ["Ongeveer 1000", "Ongeveer 2000", "Ongeveer 5000", "Ongeveer 10.000"],
                correct: "Ongeveer 5000",
                bijbelplaats: "Johannes 6:10"
            },
            {
                vraag: "Wat zei Jezus tegen Marta voordat Hij Lazarus opwekte?",
                antwoorden: ["Ik ben de weg, de waarheid en het leven", "Ik ben de opstanding en het leven", "Ik ben de goede herder", "Ik ben het licht van de wereld"],
                correct: "Ik ben de opstanding en het leven",
                bijbelplaats: "Johannes 11:25"
            },
            {
                vraag: "Jezus zei dat iedereen aan één ding zou kunnen zien dat Zijn leerlingen bij Hem horen. Wat was dat?",
                antwoorden: ["Dat ze veel bidden", "Dat ze elkaar liefhebben", "Dat ze veel kennis hebben", "Dat ze altijd witte kleren dragen"],
                correct: "Dat ze elkaar liefhebben",
                bijbelplaats: "Johannes 13:34-35"
            },
            {
                vraag: "Jezus beloofde Zijn leerlingen dat na Zijn vertrek \"de Trooster\" of \"de Pleitbezorger\" zou komen. Wie of wat bedoelde Hij daarmee?",
                antwoorden: ["Engelen", "De Heilige Geest", "Een profeet", "Een nieuw boek"],
                correct: "De Heilige Geest",
                bijbelplaats: "Johannes 14:16-17, 26"
            },
            {
                vraag: "Wat schreef Pilatus op het bordje boven het kruis, in drie talen?",
                antwoorden: ["Misdadiger", "Jezus van Nazaret, de koning van de Joden", "Gekruisigd op streng bevel van de Romeinse keizer", "Hij noemde Zichzelf koning"],
                correct: "Jezus van Nazaret, de koning van de Joden",
                bijbelplaats: "Johannes 19:19-20"
            },
            {
                vraag: "Na de opstanding stelde Jezus Petrus bij het meer drie keer dezelfde vraag, en gaf hem daarbij telkens een opdracht. Wat vroeg en zei Hij?",
                antwoorden: ["Waarom heb je Mij verloochend? Beloof dat het nooit meer gebeurt", "Heb je Mij lief? Zorg voor Mijn lammeren en schapen", "Waar zijn de anderen? Ga ze voor Mij halen", "Tel de vissen nog eens, want volgens Mij ontbreekt er één"],
                correct: "Heb je Mij lief? Zorg voor Mijn lammeren en schapen",
                bijbelplaats: "Johannes 21:15-17"
            },
            {
                vraag: "Een man die Nikodemus heette, kwam 's nachts bij Jezus op bezoek. Tot welke groep behoorde hij?",
                antwoorden: ["De farizeeën", "De Romeinse soldaten", "De tollenaars", "De vissers"],
                correct: "De farizeeën",
                bijbelplaats: "Johannes 3:1"
            },
            {
                vraag: "Jezus vertelde over een schaapskooi waar de schapen 's nachts veilig binnen zijn. Hij zei dat de schapen alleen via Hem naar binnen konden. Hoe noemde Hij Zichzelf in dat beeld?",
                antwoorden: ["De deur", "De muur", "Het dak", "Het raam"],
                correct: "De deur",
                bijbelplaats: "Johannes 10:7-9"
            },
            {
                vraag: "Jezus vergeleek Zichzelf met een plant: \"Ik ben de ware ___.\" Welke plant noemde Hij?",
                antwoorden: ["wijnstok", "olijfboom", "vijgenboom", "palmboom"],
                correct: "wijnstok",
                bijbelplaats: "Johannes 15:1"
            },
            {
                vraag: "Jezus zei: \"Ik ben het ___ dat leven geeft.\" Welk woord hoort op de open plek?",
                antwoorden: ["brood", "water", "zout", "vuur"],
                correct: "brood",
                bijbelplaats: "Johannes 6:35"
            },
            {
                vraag: "Jezus zei dat wie bij Hem blijft, veel vrucht draagt. Wat zijn de gelovigen in dat beeld?",
                antwoorden: ["De ranken", "De bladeren", "De wortels", "De druiven"],
                correct: "De ranken",
                bijbelplaats: "Johannes 15:5"
            },
            {
                vraag: "Twee leerlingen noemen Jezus \"Rabbi\". Johannes vertelt er meteen bij wat dat betekent. Wat betekent \"Rabbi\"?",
                antwoorden: ["Meester", "Redder", "Vriend", "Koning"],
                correct: "Meester",
                bijbelplaats: "Johannes 1:38"
            },
            {
                vraag: "Jezus wast de voeten van Zijn leerlingen. Waarom was dat zo opvallend?",
                antwoorden: ["In een huis was dit werk voor de laagste bediende, terwijl Hij hun meester was", "Het mocht alleen op de sabbat gebeuren en het was geen sabbat", "Het was een taak van de gastvrouw, niet van een man", "Het gebeurde normaal pas na de maaltijd, niet ervoor"],
                correct: "In een huis was dit werk voor de laagste bediende, terwijl Hij hun meester was",
                bijbelplaats: "Johannes 13:5"
            },
            {
                vraag: "Jezus stelt de goede herder tegenover een huurling. Wat is het verschil?",
                antwoorden: ["Een huurling hoedt de schapen voor geld en vlucht bij gevaar, want ze zijn niet van hem", "Een huurling werkt alleen in de zomer, een herder het hele jaar", "Een huurling mag de schapen niet aanraken, een herder wel", "Een huurling hoedt runderen, een herder schapen"],
                correct: "Een huurling hoedt de schapen voor geld en vlucht bij gevaar, want ze zijn niet van hem",
                bijbelplaats: "Johannes 10:12"
            },
            {
                vraag: "Wat zei Tomas toen hij Jezus na de opstanding zag?",
                antwoorden: ["Mijn Heer en mijn God!", "Het is echt Jezus!", "Vergeef mij", "Waarom bent U eerst zonder mij gekomen?"],
                correct: "Mijn Heer en mijn God!",
                bijbelplaats: "Johannes 20:28"
            },
            {
                vraag: "Johannes vertelt wie er op de eerste dag van de week als eerste bij het graf van Jezus kwam. Wie was dat?",
                antwoorden: ["Petrus", "Maria Magdalena", "Tomas", "De twaalf leerlingen"],
                correct: "Maria Magdalena",
                bijbelplaats: "Johannes 20:1"
            }
        ],
        expert: [
            {
                vraag: "Tomas zei tegen Jezus dat de leerlingen niet wisten waar Hij heen ging. Wat antwoordde Jezus daarop?",
                antwoorden: ["Ik ben de goede herder", "Ik ben de weg, de waarheid en het leven", "Ik ben het brood dat leven geeft", "Ik ben de opstanding en het eeuwige leven"],
                correct: "Ik ben de weg, de waarheid en het leven",
                bijbelplaats: "Johannes 14:5-6"
            },
            {
                vraag: "Hoeveel dagen lag Lazarus al in het graf toen Jezus kwam om hem op te wekken?",
                antwoorden: ["1 dag", "2 dagen", "4 dagen", "7 dagen"],
                correct: "4 dagen",
                bijbelplaats: "Johannes 11:17"
            },
            {
                vraag: "Welke leerling vroeg in de afscheidsrede: \"Heer, laat ons de Vader zien\"?",
                antwoorden: ["Petrus", "Filippus", "Tomas", "Matteüs"],
                correct: "Filippus",
                bijbelplaats: "Johannes 14:8"
            },
            {
                vraag: "In het evangelie van Johannes tellen uitleggers zeven bijzondere wonderen van Jezus. Welk wonder gebeurde er als eerste?",
                antwoorden: ["De genezing van de blindgeborene", "Het water dat wijn werd in Kana", "De opwekking van Lazarus", "De wonderbaarlijke visvangst"],
                correct: "Het water dat wijn werd in Kana",
                bijbelplaats: "Johannes 2:1-11",
                uitleg: "De eerste twee wonderen nummert Johannes zelf: het water dat wijn werd in Kana is het eerste (Johannes 2:11), de genezing van de zoon van een koninklijke ambtenaar het tweede (Johannes 4:54). Daarna telt hij niet verder; de zeven wonderen zijn een telling van latere uitleggers."
            },
            {
                vraag: "Hoeveel stenen watervaten stonden er bij de bruiloft in Kana?",
                antwoorden: ["3", "6", "7", "12"],
                correct: "6",
                bijbelplaats: "Johannes 2:6",
                uitleg: "In het Grieks staat dat elk vat twee of drie metreten kon bevatten. Een metreet was ongeveer 39 liter, dus elk vat hield zo'n 80 tot 120 liter. Zes vaten samen leverden vijfhonderd tot zevenhonderd liter wijn — een enorme hoeveelheid."
            },
            {
                vraag: "Hoeveel vissen telde de wonderbaarlijke vangst toen de leerlingen na de opstanding het net binnenhaalden?",
                antwoorden: ["99", "120", "153", "500"],
                correct: "153",
                bijbelplaats: "Johannes 21:11"
            },
            {
                vraag: "Toen Andreas zijn broer Simon bij Jezus bracht, gaf Jezus hem een nieuwe naam: Kefas. Wat betekent die naam?",
                antwoorden: ["De rots", "De vurige", "De zoon van Zebedeüs", "De visser"],
                correct: "De rots",
                bijbelplaats: "Johannes 1:42"
            },
            {
                vraag: "Hoe heette de man bij het bad van Betesda in Jeruzalem die al 38 jaar ziek was en slecht kon lopen, en door Jezus genezen werd?",
                antwoorden: ["Bartimeüs", "Een man die niet bij naam wordt genoemd", "Lazarus", "Nikodemus"],
                correct: "Een man die niet bij naam wordt genoemd",
                bijbelplaats: "Johannes 5:1-9"
            },
            {
                vraag: "Filippus nam Natanaël mee naar Jezus. Ze hadden elkaar nooit ontmoet, maar Jezus zei dat Hij Natanaël al had gezien, nog voordat Filippus hem riep. Waar had Hij hem gezien?",
                antwoorden: ["Onder de vijgenboom", "In de tempel, terwijl hij bad", "Op de markt", "Op het land, aan het werk"],
                correct: "Onder de vijgenboom",
                bijbelplaats: "Johannes 1:47-49",
                uitleg: "Een vijgenboom gaf koele schaduw. In latere Joodse geschriften lees je dat leraren daar graag zaten om de heilige boeken te bestuderen. Wat Natanaël er precies deed, vertelt Johannes niet. Maar Natanaël begreep meteen: deze man kent mij, terwijl we elkaar nooit ontmoet hebben."
            },
            {
                vraag: "In het evangelie van Johannes komt telkens een leerling voor die \"de leerling van wie Jezus hield\" wordt genoemd, zonder dat zijn naam erbij staat. Wie is het volgens de vroege kerk?",
                antwoorden: ["Petrus", "Johannes", "Andreas", "Tomas"],
                correct: "Johannes",
                bijbelplaats: "Johannes 13:23; 19:26; 21:24 · Irenaeus, Tegen de ketterijen 3.1.1",
                uitleg: "Deze leerling wordt nooit bij naam genoemd. Aan het slot van het evangelie staat wel dat híj het is die dit alles heeft opgeschreven (Johannes 21:24). Rond het jaar 180 schrijft de kerkvader Irenaeus dat het om Johannes gaat, de leerling die bij het Laatste Avondmaal naast Jezus lag."
            },
            {
                vraag: "Na Zijn opstanding stond Jezus op een ochtend onverwachts aan de oever, terwijl de leerlingen nog aan het vissen waren. Ze zagen wel iemand staan, maar herkenden Hem eerst niet. Hoe ver lag hun boot van de oever?",
                antwoorden: ["Vijftig el (ruim twintig meter)", "Honderd el (ruim veertig meter)", "Tweehonderd el (ongeveer negentig meter)", "Vijfhonderd el (ruim tweehonderd meter)"],
                correct: "Tweehonderd el (ongeveer negentig meter)",
                bijbelplaats: "Johannes 21:8",
                uitleg: "Een el was ongeveer 45 centimeter: de lengte van de onderarm van een volwassene, van de elleboog tot de vingertoppen. Tweehonderd el is dus zo'n negentig meter — bijna de lengte van een voetbalveld. Pas toen het net vol zat, zei Johannes tegen Petrus: \"Het is de Heer!\""
            },
            {
                vraag: "Je kunt in de Dode Zee gaan zwemmen zonder ooit te zinken: je blijft er vanzelf drijven, alsof het water je draagt. Hoe kan dat?",
                antwoorden: ["Er zit zoveel zout in het water dat het je omhoog duwt", "Het water is er zo koud dat het je omhoog stuwt", "Er borrelt van onderaf steeds lucht uit de bodem omhoog", "Het meer is overal zo ondiep dat je gewoon kunt staan"],
                correct: "Er zit zoveel zout in het water dat het je omhoog duwt",
                bijbelplaats: "Genesis 14:3",
                uitleg: "Een liter zout water is zwaarder dan een liter gewoon water, en daardoor draagt het je beter. Het water van de Dode Zee zit zó vol zout dat er geen vissen of waterplanten in kunnen leven, alleen piepkleine organismen die tegen veel zout kunnen. Vandaar de naam Dode Zee. De oever is bovendien de laagste plek op het land van de hele aarde: ruim 400 meter onder de zeespiegel."
            },
            {
                vraag: "De Jordaan is de belangrijkste rivier uit de Bijbel. Hij stroomt van het noorden naar het zuiden door het land. Waar komt hij uiteindelijk uit?",
                antwoorden: ["In de Dode Zee, die zelf geen uitgang heeft", "In de Middellandse Zee, bij de haven van Jafo", "In de Rode Zee, waar Mozes het volk doorheen leidde", "In de Eufraat, de grote rivier in het oosten"],
                correct: "In de Dode Zee, die zelf geen uitgang heeft",
                bijbelplaats: "Jozua 3:16",
                uitleg: "De Jordaan ontspringt in het noorden, aan de voet van de berg Hermon. Onderweg stroomt hij door het meer van Galilea. Daarna loopt de Jordaan verder naar het zuiden en komt uit in de Dode Zee.\n\nDe Dode Zee heeft geen uitgang: het water kan nergens heen en verdampt in de hitte. Het zout blijft achter, en daarom is het water daar zo zout dat je er vanzelf in blijft drijven.\n\nIn de tijd van Jezus lag er in het noorden nog een klein meer, het Hulameer, waar de Jordaan ook doorheen stroomde. Het Hulameer bestaat vandaag bijna niet meer: in de jaren vijftig is het grotendeels drooggelegd om er landbouwgrond van te maken. Later is een klein deel weer onder water gezet, als natuurgebied waar trekvogels rusten."
            },
            {
                vraag: "In het evangelie van Johannes hebben de wonderen van Jezus een eigen, bijzondere naam. Hoe noemt Johannes ze?",
                antwoorden: ["Tekenen", "Krachten", "Wonderwerken", "Machtige daden"],
                correct: "Tekenen",
                bijbelplaats: "Johannes 2:11"
            },
            {
                vraag: 'In de Bijbel is een "pond" soms een geldbedrag. Wat betekent "pond" bij het "pond kostbare olie" waarmee Maria Jezus zalfde?',
                antwoorden: ["Een gewicht (ruim 300 gram)", "Een gewicht (een halve kilo)", "Een grote som geld, genoeg voor een heel huis", "Een tijdsmaat"],
                correct: "Een gewicht (ruim 300 gram)",
                bijbelplaats: "Johannes 12:3",
                uitleg: "Het woord dat hier met \"pond\" vertaald wordt, is een gewichtsmaat van ongeveer 327 gram (een Romeins pond) — het gaat dus om het gewicht van de olie, niet om geld. Een Nederlands pond is 500 gram; een Romeins pond was dus een stuk lichter."
            },
            {
                vraag: "Maria uit Betanië zalfde Jezus' voeten met heel kostbare nardusolie. Hoeveel was die olie ongeveer waard?",
                antwoorden: ["Driehonderd denarie", "Drie denarie", "Vijftig denarie", "Een paar muntjes"],
                correct: "Driehonderd denarie",
                bijbelplaats: "Johannes 12:5",
                uitleg: "Driehonderd denarie was ongeveer een heel jaar aan daglonen — een enorm bedrag. Judas vond het verkwisting, maar Jezus nam het voor Maria op: zij had het gedaan met het oog op de dag van Zijn begrafenis (Johannes 12:7)."
            },
            {
                vraag: 'Jezus zat moe bij de put toen Hij de Samaritaanse vrouw ontmoette. Het was "ongeveer het zesde uur". Hoe laat was dat?',
                antwoorden: [
                    "Rond het middaguur (12 uur)",
                    "Aan het begin van de ochtend (9 uur)",
                    "Halverwege de middag (3 uur)",
                    "Bij zonsondergang (6 uur 's avonds)"
                ],
                correct: "Rond het middaguur (12 uur)",
                bijbelplaats: "Johannes 4:6",
                uitleg: "Geteld vanaf zonsopgang is het \"zesde uur\" ongeveer twaalf uur 's middags: het heetst van de dag. Water putten deed men meestal tegen de avond, als het koeler was (Genesis 24:11). Dit was dus een ongewone tijd om water te halen, en Jezus was moe van de reis."
            },
            {
                vraag: "De vier evangeliën zijn niet allemaal tegelijk geschreven. Als hoeveelste van de vier is het evangelie van Johannes ontstaan?",
                antwoorden: ["Als eerste", "Als tweede", "Als derde", "Als laatste"],
                correct: "Als laatste",
                bijbelplaats: "algemeen",
                uitleg: "Matteüs, Marcus en Lucas lijken veel op elkaar; ze worden de \"synoptische\" evangeliën genoemd. Johannes is heel anders van stijl en wordt door de meeste geleerden als laatste gedateerd, rond het jaar 90 na Christus. Het heet ook wel \"het vierde evangelie\"."
            },
            {
                vraag: "Jezus zei iets bijzonders over Zichzelf: \"Voordat ___ er was, ben Ik.\" Hij bedoelde dat Hij al lang vóór deze persoon bestond. Over wie ging het?",
                antwoorden: ["Abraham", "Mozes", "David", "Noach"],
                correct: "Abraham",
                bijbelplaats: "Johannes 8:58",
                uitleg: "Jezus zegt niet \"was Ik\", maar \"ben Ik\". Dat doet denken aan de naam waarmee God Zich aan Mozes bekendmaakte: \"Ik ben\" (Exodus 3:14). Jezus zegt hiermee dat Hij er altijd al was, net als God. Daar begint Johannes zijn evangelie ook mee: \"In het begin was het Woord, het Woord was bij God en het Woord was God\" (Johannes 1:1). Wie niet geloofde dat Jezus Gods Zoon was, vond dit godslastering: een mens die zegt dat hij God is. Daarom raapten sommige toehoorders stenen op. Maar Jezus verborg Zich en verliet de tempel (Johannes 8:59)."
            },
            {
                vraag: "Jezus zei: \"Ik ben de goede herder.\" Wat doet de goede herder voor Zijn schapen?",
                antwoorden: [
                    "Hij geeft Zijn leven voor de schapen",
                    "Hij verkoopt ze",
                    "Hij laat ze alleen",
                    "Hij laat ze door een knecht in de gaten houden"
                ],
                correct: "Hij geeft Zijn leven voor de schapen",
                bijbelplaats: "Johannes 10:11"
            },
            {
                vraag: "Jezus stuurt een blinde man naar het badwater Siloam. Johannes schrijft erbij wat die naam betekent. Wat betekent \"Siloam\"?",
                antwoorden: ["Gezonden", "Genezen", "Levend water", "Geopend"],
                correct: "Gezonden",
                bijbelplaats: "Johannes 9:7"
            },
            {
                vraag: "Op de bruiloft in Kana stonden grote stenen watervaten klaar. Waar dienden die voor?",
                antwoorden: ["Voor het ritueel wassen van handen en vaatwerk, zoals de Joodse gewoonte was", "Voor het bewaren van regenwater voor tijden van droogte", "Voor het mengen van wijn met water tijdens de maaltijd", "Voor het wassen van de voeten van de gasten bij binnenkomst"],
                correct: "Voor het ritueel wassen van handen en vaatwerk, zoals de Joodse gewoonte was",
                bijbelplaats: "Johannes 2:6",
                uitleg: "Johannes vertelt dat de vaten er stonden voor de reiniging die bij de Joden gebruikelijk was. Voor het eten wasten Joden hun handen, en ook bekers en kommen werden gereinigd (Marcus 7:3-4). De vaten waren van steen, omdat steen volgens de Joodse regels niet onrein kon worden."
            },
            {
                vraag: "Jezus werd na Zijn arrestatie eerst naar Annas gebracht en daarna naar Kajafas, die dat jaar hogepriester was. Waarom brachten ze Hem eerst naar Annas?",
                antwoorden: ["Annas was zelf eerder hogepriester geweest en had nog veel invloed; Kajafas was zijn schoonzoon", "Er waren altijd twee hogepriesters tegelijk in dienst", "De een ging over de tempel, de ander over de synagogen", "Annas verving Kajafas als die ziek was"],
                correct: "Annas was zelf eerder hogepriester geweest en had nog veel invloed; Kajafas was zijn schoonzoon",
                bijbelplaats: "Johannes 18:13",
                uitleg: "Volgens de wet van Mozes bleef een hogepriester zijn leven lang in functie. Onder Romeins bestuur benoemde en ontsloeg de gouverneur hen echter naar believen. Annas was ongeveer tien jaar hogepriester geweest en werd afgezet, maar hij bleef achter de schermen de machtigste man in Jeruzalem: vijf van zijn zonen én zijn schoonzoon Kajafas werden na hem hogepriester.\n\nWie iets wilde regelen, ging dus eerst langs Annas. Johannes zegt er zelf bij dat Annas de schoonvader van Kajafas was (Johannes 18:13). Dat verklaart ook waarom Lucas twee namen tegelijk noemt als hij vertelt wanneer Johannes de Doper begon (Lucas 3:2)."
            },
            {
                vraag: "Bij de arrestatie van Jezus kwam er een cohort mee, een afdeling van het Romeinse leger. Hoe groot was zo'n cohort?",
                antwoorden: ["Zo'n vijfhonderd soldaten, een tiende deel van een legioen", "Ongeveer tachtig man, de groep van één centurio", "Ongeveer tien soldaten met één aanvoerder", "Het hele Romeinse leger in Judea"],
                correct: "Zo'n vijfhonderd soldaten, een tiende deel van een legioen",
                bijbelplaats: "Johannes 18:3",
                uitleg: "Het Romeinse leger was opgedeeld in legioenen van zo'n vijfduizend man, en elk legioen bestond weer uit tien cohorten. In Jeruzalem lag één cohort gelegerd, in de burcht Antonia naast de tempel. Vooral tijdens de feesten, wanneer de stad volstroomde met pelgrims en de kans op onrust het grootst was, hielden de soldaten van daaruit de tempel goed in de gaten. Johannes is de enige evangelist die vertelt dat er Romeinse soldaten meekwamen bij de arrestatie; de andere drie noemen alleen de tempelwacht."
            },
            {
                vraag: "Welke talen sprak men in Israël in de tijd van Jezus?",
                antwoorden: ["Vooral Aramees, daarnaast Hebreeuws en Grieks", "Alleen Hebreeuws, want dat was de taal van de Bijbel", "Alleen Latijn, want de Romeinen waren de baas", "Aramees in het noorden en Grieks in het zuiden"],
                correct: "Vooral Aramees, daarnaast Hebreeuws en Grieks",
                bijbelplaats: "Johannes 19:20",
                uitleg: "Thuis en op straat sprak men meestal Aramees — dat is de taal van Talita koemi, Effata en Abba. Het is een heel andere taal dan het Armeens van Armenië: Aramees is genoemd naar Aram, een streek in het huidige Syrië. In de tijd van Jezus sprak men het ook daar, en in het gebied dat nu Irak heet. Hebreeuws was de taal van de heilige boeken en werd voorgelezen in de synagoge; sommigen spraken het ook in het dagelijks leven. Het lijkt op Aramees zoals Nederlands op Duits lijkt. Grieks was de grote taal van het oostelijke deel van het Romeinse Rijk. Veel mensen spraken het, vooral in de steden en bij handel en reizen. Daarom zijn alle boeken van het Nieuwe Testament die we kennen in het Grieks geschreven.\n\nLatijn hoorde vooral bij het Romeinse leger en de Romeinse bestuurders.\n\nDat verklaart het bordje boven het kruis: Pilatus liet het opschrift in het Hebreeuws, Latijn en Grieks zetten, zodat iedereen het kon lezen. Met \"Hebreeuws\" kan Johannes hier ook het Aramees bedoelen: hij gebruikt dat woord ook voor Aramese namen, zoals Golgota (Johannes 19:17)."
            },
            {
                vraag: "Op de bruiloft in Kana proefde de \"ceremoniemeester\" de wijn. Wat was zijn taak?",
                antwoorden: ["Hij leidde het feest en zag toe op het eten en drinken", "Hij sprak de zegen uit over het bruidspaar", "Hij hield bij welke gasten een geschenk hadden meegebracht", "Hij speelde muziek en leidde de dansen"],
                correct: "Hij leidde het feest en zag toe op het eten en drinken",
                bijbelplaats: "Johannes 2:9"
            },
            {
                vraag: "De vrouw bij de put zegt: \"U hebt niet eens een emmer, en de put is diep.\" Waarmee haalde je water uit een put?",
                antwoorden: ["Een leren emmer aan een lang touw, die je liet zakken en weer ophaalde", "Een houten bak op een hefboom", "Een koperen ketel die aan een ketting hing", "Een rieten mand met pek aan de binnenkant"],
                correct: "Een leren emmer aan een lang touw, die je liet zakken en weer ophaalde",
                bijbelplaats: "Johannes 4:11"
            },
            {
                vraag: "'s Nachts brachten herders hun schapen samen in één kooi met een poortwachter. Hoe vond een herder 's ochtends zijn eigen schapen terug?",
                antwoorden: ["Hij riep, en zijn schapen herkenden zijn stem en kwamen naar hem toe", "Hij had elk schaap een merkteken op de vacht gegeven", "De poortwachter hield bij welk schaap van wie was", "Hij telde ze, want elke herder had er evenveel"],
                correct: "Hij riep, en zijn schapen herkenden zijn stem en kwamen naar hem toe",
                bijbelplaats: "Johannes 10:1-3"
            },
            {
                vraag: "Jezus zegt dat de wijnbouwer elke rank die vrucht draagt, snoeit. Waarom doet een wijnbouwer dat?",
                antwoorden: ["Zodat de kracht van de plant naar minder ranken gaat en die meer druiven geven", "Om de plant kleiner te houden zodat hij in de rij past", "Om het hout te gebruiken als brandstof in de winter", "Om te zien welke ranken ziek zijn geworden"],
                correct: "Zodat de kracht van de plant naar minder ranken gaat en die meer druiven geven",
                bijbelplaats: "Johannes 15:2"
            },
            {
                vraag: "Bij het Laatste Avondmaal lag een van de leerlingen tegen Jezus aan. Hoe zat men toen aan tafel?",
                antwoorden: ["Half liggend rond een lage tafel, steunend op één elleboog", "Rechtop op houten stoelen aan een hoge tafel", "Gehurkt op de vloer, zonder tafel", "Elk op een eigen matje, met het eten in het midden"],
                correct: "Half liggend rond een lage tafel, steunend op één elleboog",
                bijbelplaats: "Johannes 13:23",
                uitleg: "Bij een gewone maaltijd zat men, maar bij een feestmaal lag men aan — een gewoonte die de Joden van de Grieken hadden overgenomen. Je lag op je linkerzij op een bank, met je hoofd naar de tafel en je voeten naar buiten. Daardoor had je hoofd vlak bij de borst van je buurman. Dat maakt twee dingen begrijpelijk: dat Johannes tegen Jezus aan kon leunen, en dat Maria in Betanië Jezus' voeten kon zalven zonder onder de tafel te kruipen (Johannes 12:3)."
            },
            {
                vraag: "Voor wie hield Maria Magdalena Jezus, toen ze Hem na de opstanding bij het graf zag?",
                antwoorden: ["De bewaker van het graf", "De tuinman", "Een soldaat", "Een van de leerlingen"],
                correct: "De tuinman",
                bijbelplaats: "Johannes 20:15"
            },
            {
                vraag: "Het meer van Galilea heeft in de Bijbel meer dan één naam. Welke van deze namen hoort er níet bij?",
                antwoorden: ["Het meer van Gennesaret", "Het meer van Tiberias", "Het meer van Kinneret", "De Zoutzee"],
                correct: "De Zoutzee",
                bijbelplaats: "Lucas 5:1 · Johannes 6:1 · Numeri 34:11",
                uitleg: "Het meer heeft in de Bijbel verschillende namen. In het Oude Testament heet het het meer van Kinneret (Numeri 34:11). Die naam hoorde ook bij een oude stad aan de oever (Jozua 19:35). Vaak hoor je dat het meer zo heet omdat het de vorm van een harp heeft, in het Hebreeuws kinnor, maar daarover zijn de geleerden het niet eens. Lucas noemt het het meer van Gennesaret (Lucas 5:1), naar de vruchtbare vlakte aan de westoever. Johannes noemt het ook het meer van Tiberias (Johannes 6:1), naar de stad die Herodes Antipas aan de oever bouwde en vernoemde naar keizer Tiberius.\n\nDe Zoutzee is een andere naam, maar dan voor de Dode Zee (Genesis 14:3)."
            }
        ]
    }
};

// === Extra evangelievragen (uit woordenboek-vragen-bijbelkidsquiz.md) =========
// Toegevoegd aan de bestaande pools, in exact hetzelfde objectformaat
// ({ vraag, antwoorden, correct, bijbelplaats }). Mapping: kopje -> boek,
// [Gevorderd] -> advanced. De pool-, hussel-, win- en scorelogica blijft
// ongemoeid; de niveaus worden alleen groter en de bestaande pool-trekking
// (10 uit de pool) pakt dat vanzelf op.
// === Matteüs Beginner — 10 extra vragen (uit matteus-beginner-10-nieuwe-vragen.js)
// Zelfde objectformaat, sommige met het optionele 'uitleg'-veld. Pool 10 -> 20.
// === Thema "Maten, geld & tijd" — verdeeld over de evangelieboeken ============
// Veldnamen aangepast aan de bestaande structuur (opties->antwoorden,
// antwoord->correct) en niveau "gevorderd"->advanced. Elke vraag is op het
// evangelie in zijn bijbelplaats geplaatst. Pool-/hussel-/win-/scorelogica
// blijft ongemoeid; de niveaus worden alleen groter.
// =====================================================================
// Romeinen — vragenpool (55 vragen: beginner 24, advanced 15, expert 16)
// Formaat gelijk aan de evangeliën: vraag / antwoorden / correct /
// bijbelplaats. vragenData is hierboven al gedefinieerd, dus toevoegen mag.
// =====================================================================
vragenData["Romeinen"] = {
    beginner: [
        {
            vraag: "Wie schreef de brief aan de Romeinen?",
            antwoorden: ["Petrus", "Paulus", "Johannes", "Jakobus"],
            correct: "Paulus",
            bijbelplaats: "Romeinen 1:1"
        },
        {
            vraag: "Paulus geeft een korte regel over wat je moet doen als iemand jou kwaad doet. Wat schrijft hij?",
            antwoorden: ["Overwin het kwade door het goede", "Doe precies hetzelfde terug", "Doe alsof je niets merkt", "Blijf vertellen wat hij verkeerd deed en vergeet het nooit"],
            correct: "Overwin het kwade door het goede",
            bijbelplaats: "Romeinen 12:21",
            uitleg: "Stel je voor: een vriend van je zegt iets gemeens waar anderen bij staan. Je eerste gedachte is om iets net zo gemeens terug te zeggen. Dat noemt Paulus \"overwonnen worden door het kwade\": het gemene wint, want nu doen jullie het allebei. Zijn raad is om het andersom te doen. Niet terugpakken, maar iets goeds doen — hem toch groeten de volgende dag, of vragen wat er aan de hand was. Dat is veel moeilijker dan terugpakken, maar het is het enige wat de ruzie echt kan laten ophouden. Overwinnen betekent hier dus niet dat jij wint van hem, maar dat het gemene gedrag geen terrein wint in jullie hart.\n\nPaulus bedoelt niet dat je alles maar moet laten gebeuren. Jezelf liefhebben hoort er namelijk ook bij. \"Heb je naaste lief als jezelf\" betekent dat je jezelf niet overslaat: wie steeds wordt gepest of pijn gedaan, mag zich verdedigen en hulp zoeken bij iemand die kan ingrijpen. Vlak vóór deze regel schrijft Paulus zelf dat je in vrede moet leven \"voor zover het van jou afhangt\" — hij weet dus goed dat het niet altijd alleen van jou afhangt."
        },
        {
            vraag: "Wat voor soort tekst is \"Romeinen\"?",
            antwoorden: ["Een lied", "Een evangelie", "Een gebed", "Een brief"],
            correct: "Een brief",
            bijbelplaats: "Romeinen 1:1-7"
        },
        {
            vraag: "Paulus schrijft dat álle mensen iets met elkaar gemeen hebben. Wat geldt er voor iedereen?",
            antwoorden: ["Ze zijn allemaal goed genoeg voor God", "Ze hebben allemaal gezondigd", "Ze hebben God niet nodig", "Ze maken nooit fouten"],
            correct: "Ze hebben allemaal gezondigd",
            bijbelplaats: "Romeinen 3:23"
        },
        {
            vraag: "Paulus schrijft over een geschenk van God. Wat is dat geschenk?",
            antwoorden: ["Een goede gezondheid tot je oud bent", "Een mooi huis om met je familie in te wonen", "Het eeuwige leven door Jezus Christus", "Veel land met akkers en kuddes schapen"],
            correct: "Het eeuwige leven door Jezus Christus",
            bijbelplaats: "Romeinen 6:23",
            uitleg: "Paulus zet hier twee dingen tegenover elkaar. De zonde betaalt loon, zoals een baas zijn knecht betaalt, en dat loon is de dood. Maar wat God geeft, is geen loon dat je verdient. Het is een geschenk: het eeuwige leven."
        },
        {
            vraag: "In Romeinen 8 schrijft Paulus iets bemoedigends over Gods liefde. Wat zegt hij daarover?",
            antwoorden: ["Gods liefde is alleen voor sterke mensen", "Gods liefde stopt als je te veel fouten maakt", "Je moet Gods liefde verdienen", "Niets kan ons scheiden van Gods liefde"],
            correct: "Niets kan ons scheiden van Gods liefde",
            bijbelplaats: "Romeinen 8:38-39"
        },
        {
            vraag: "In Romeinen 12 schrijft Paulus over mensen die het je moeilijk maken. Wat zegt hij dat je moet doen?",
            antwoorden: ["Zegen hen en wens hun het goede toe", "Pak ze flink terug", "Negeer ze voorgoed", "Vertel iedereen hoe slecht ze zijn"],
            correct: "Zegen hen en wens hun het goede toe",
            bijbelplaats: "Romeinen 12:14; 13:3-4 · Handelingen 16:22-23, 37 · 1 Korintiërs 4:12 · 2 Korintiërs 11:25",
            uitleg: "Zegenen betekent niet dat je alles maar goed moet vinden. In het volgende hoofdstuk schrijft Paulus dat een overheid er hoort te zijn om het kwaad te bestrijden. Zelf merkte hij daar niet altijd veel van: drie keer werd hij met stokken geslagen, een straf die Romeinse bestuurders gaven, en in Filippi zetten ze hem zonder proces gevangen. Daar zei hij hun ook dat dit onrecht was. Toch sloeg hij niet terug: als hij werd uitgescholden, schreef hij, dan zegende hij, en als hij werd vervolgd, verdroeg hij het.\n\nLiefde en rechtvaardigheid horen bij elkaar: iemand het goede toewensen en tegelijk zeggen dat wat hij doet niet deugt, is geen tegenspraak. Het verschil zit tussen de persoon en zijn gedrag. Wie het gedrag niet durft te benoemen, is niet liefdevol, maar onverschillig."
        },
        {
            vraag: "Wat schrijft Paulus aan de christenen in Rome over hoe ze met elkaar moeten omgaan?",
            antwoorden: ["Blijf bij elkaar uit de buurt", "Heb elkaar oprecht lief", "Wees streng voor elkaar", "Praat niet met elkaar"],
            correct: "Heb elkaar oprecht lief",
            bijbelplaats: "Romeinen 12:9-10",
            uitleg: "Paulus schrijft dit niet zomaar. In de gemeente van Rome zat van alles door elkaar: geboren Joden en mensen uit allerlei andere volken, slaven en vrije mensen, rijk en arm. Ze aten anders, vierden andere feesten en hadden andere gewoonten, en verderop in de brief blijkt dat ze daar flink ruzie over maakten. \"Heb elkaar oprecht lief\" is dus geen mooie zin over mensen die het toch al met elkaar eens waren, maar een opdracht aan mensen die dat juist niet waren.\n\nDat is nog steeds zo: in veel kerken zitten mensen uit heel verschillende landen bij elkaar, en elkaar oprecht liefhebben kost daar soms moeite — precies waar Paulus het over heeft."
        },
        {
            vraag: "Paulus schrijft over het goede nieuws, het evangelie. Voor wie is dat goede nieuws?",
            antwoorden: ["Alleen Joodse mensen", "Alleen Romeinse mensen", "Iedereen die gelooft", "Wie zich aan alle regels houdt"],
            correct: "Iedereen die gelooft",
            bijbelplaats: "Romeinen 1:16"
        },
        {
            vraag: "Paulus schrijft dat je iets van God kunt herkennen in de wereld om je heen. Waarin kun je iets van God zien?",
            antwoorden: ["In alles wat er geschapen is", "In de gebouwen van de stad", "In de boeken van geleerden", "In de wetten van de keizer"],
            correct: "In alles wat er geschapen is",
            bijbelplaats: "Romeinen 1:20"
        },
        {
            vraag: "Paulus zegt dat je door te geloven in Jezus iets moois krijgt in je verhouding met God. Wat krijg je dan?",
            antwoorden: ["Vrede met God", "Macht over andere mensen", "Een leven zonder tegenslag", "Een vaste plek vooraan in de synagoge"],
            correct: "Vrede met God",
            bijbelplaats: "Romeinen 5:1"
        },
        {
            vraag: "Paulus schrijft iets bemoedigends voor de mensen die van God houden. Wat doet God met alles wat er in hun leven gebeurt?",
            antwoorden: ["Hij laat het meewerken tot iets goeds", "Hij laat het zomaar gebeuren", "God is een straffende God, dus af en toe straft Hij omdat Hij daar zin in heeft", "Hij houdt Zich erbuiten"],
            correct: "Hij laat het meewerken tot iets goeds",
            bijbelplaats: "Romeinen 8:28"
        },
        {
            vraag: "Paulus schrijft bemoedigend: \"Als God vóór ons is, wie kan dan tégen ons zijn?\" Wat wil hij hiermee duidelijk maken?",
            antwoorden: ["Dat niemand sterker is dan God, dus dat we niet bang hoeven te zijn", "Dat we altijd onze zin zullen krijgen", "Dat we nooit meer verdrietig zullen zijn", "Dat God al onze vijanden voor ons zal komen straffen en verslaan"],
            correct: "Dat niemand sterker is dan God, dus dat we niet bang hoeven te zijn",
            bijbelplaats: "Romeinen 8:31"
        },
        {
            vraag: "Paulus schrijft dat je gered wordt als je in je hart gelooft dat God Jezus uit de dood heeft opgewekt, en hardop zegt wie Jezus is. Wat zeg je dan over Hem?",
            antwoorden: ["Dat Hij de Heer is", "Dat Hij de koning van Rome is", "Dat Hij een profeet is", "Dat Hij een engel is"],
            correct: "Dat Hij de Heer is",
            bijbelplaats: "Romeinen 10:9"
        },
        {
            vraag: "Paulus haalt een oude belofte aan, over iedereen die de naam van de Heer aanroept. Wat belooft God zo iemand?",
            antwoorden: ["Dat hij gered wordt", "Dat hij alles zal begrijpen", "Dat zijn wensen vervuld worden", "Dat hij een teken zal zien"],
            correct: "Dat hij gered wordt",
            bijbelplaats: "Romeinen 10:13 · Joël 3:5"
        },
        {
            vraag: "Paulus legt uit hoe iemand tot geloof komt. Hoe gebeurt dat?",
            antwoorden: ["Door te luisteren naar de boodschap over Christus", "Door hard te werken", "Door veel te reizen en veel van de wereld te zien", "Door zoveel mogelijk goede daden te verzamelen"],
            correct: "Door te luisteren naar de boodschap over Christus",
            bijbelplaats: "Romeinen 10:17"
        },
        {
            vraag: "Paulus schrijft: \"Wees blij met wie blij is en wees begaan met wie verdriet heeft.\" Wat bedoelt hij?",
            antwoorden: ["Leef echt met anderen mee, of ze nu blij of verdrietig zijn", "Bemoei je liever helemaal niet met het verdriet van anderen", "Zeg tegen hen dat het wel meevalt", "Laat hen liever even alleen"],
            correct: "Leef echt met anderen mee, of ze nu blij of verdrietig zijn",
            bijbelplaats: "Romeinen 12:15"
        },
        {
            vraag: "Paulus zegt dat je je schulden moet betalen, maar dat er één ding is dat je elkaar altijd schuldig blijft. Wat is dat?",
            antwoorden: ["Elkaar liefhebben", "Elkaar gehoorzamen", "Elkaar bewonderen", "Elkaar volgen"],
            correct: "Elkaar liefhebben",
            bijbelplaats: "Romeinen 13:8"
        },
        {
            vraag: "Paulus herhaalt een bekende regel uit de wet van Mozes. Wie moet je volgens die regel liefhebben als jezelf?",
            antwoorden: ["Je naaste", "Je koning", "Je leraar", "Je baas"],
            correct: "Je naaste",
            bijbelplaats: "Romeinen 13:9 · Leviticus 19:18"
        },
        {
            vraag: "Tegen het eind van zijn brief wenst Paulus de gelovigen vreugde en vrede toe. Hij geeft God daarbij een mooie naam. Welke naam is dat?",
            antwoorden: ["De God van de hoop", "De God van de feesten", "De God van de regels", "De God van de stilte"],
            correct: "De God van de hoop",
            bijbelplaats: "Romeinen 15:13"
        },
        {
            vraag: "Paulus geeft praktische raad: deel met mensen die iets nodig hebben. En wat moet je doen als er mensen bij je aankloppen?",
            antwoorden: ["Ontvang hen hartelijk in je huis", "Wacht tot zij jou eerst uitnodigen", "Help alleen mensen die je goed kent", "Geef pas als je genoeg overhoudt"],
            correct: "Ontvang hen hartelijk in je huis",
            bijbelplaats: "Romeinen 12:13"
        },
        {
            vraag: "Paulus zegt: doe niet zomaar mee met alles wat de mensen om je heen doen. Wat moet je in plaats daarvan doen?",
            antwoorden: ["Je vanbinnen laten vernieuwen door God", "Precies blijven zoals je altijd was", "Gewoon doen wat de meeste mensen doen", "Je nergens iets van aantrekken"],
            correct: "Je vanbinnen laten vernieuwen door God",
            bijbelplaats: "Romeinen 12:2"
        },
        {
            vraag: "Paulus schrijft over mensen die zich door Gods Geest laten leiden. Hoe noemt hij hen?",
            antwoorden: ["Kinderen van God", "Ambtenaren van God", "Soldaten van God", "Gasten van God"],
            correct: "Kinderen van God",
            bijbelplaats: "Romeinen 8:14"
        },
        {
            vraag: "Aan wie schreef Paulus de brief aan de Romeinen?",
            antwoorden: ["De christenen in Rome", "De christenen in Korinte", "De keizer van Rome", "De leiders van de tempel in Jeruzalem"],
            correct: "De christenen in Rome",
            bijbelplaats: "Romeinen 1:7"
        }
    ],
    advanced: [
        {
            vraag: "Waarmee heeft God ons hart gevuld, schrijft Paulus?",
            antwoorden: ["Met niets", "Met Zijn liefde, door de Heilige Geest", "Met wijsheid over alle dingen op aarde", "Met angst"],
            correct: "Met Zijn liefde, door de Heilige Geest",
            bijbelplaats: "Romeinen 5:5"
        },
        {
            vraag: "Paulus gebruikt een beeld om te zeggen dat het oude leven echt voorbij is. Waarmee vergelijkt hij de doop?",
            antwoorden: ["Met sterven en begraven worden, en daarna opstaan", "Met een nieuwe naam krijgen", "Met het opknappen van een oud huis", "Met het aansteken van een lamp"],
            correct: "Met sterven en begraven worden, en daarna opstaan",
            bijbelplaats: "Romeinen 6:3-4"
        },
        {
            vraag: "Paulus wil het goede doen, maar merkt dat het hem niet altijd lukt. Hij roept: \"Wie zal mij redden?\" Welk antwoord geeft hij zelf?",
            antwoorden: ["Paulus zelf, als hij maar hard genoeg probeert", "Niemand, hij moet er zijn hele leven mee blijven worstelen", "Jezus Christus, onze Heer", "De wet van Mozes, als hij die nog strenger volgt"],
            correct: "Jezus Christus, onze Heer",
            bijbelplaats: "Romeinen 7:24-25"
        },
        {
            vraag: "Paulus redeneert van groot naar klein: als God zelfs Zijn eigen Zoon gaf, wat volgt daaruit dan?",
            antwoorden: ["Dan zal Hij ons ook al het andere geven", "Dan hoeven wij verder niets meer te doen", "Dan mogen wij Hem vragen wat we maar willen", "Dan is Hij ons verder niets meer verschuldigd"],
            correct: "Dan zal Hij ons ook al het andere geven",
            bijbelplaats: "Romeinen 8:32"
        },
        {
            vraag: "Paulus schrijft over christenen die het zwaar hebben, en noemt in één zin drie dingen die dan bij elkaar horen. Welke drie dingen zijn dat?",
            antwoorden: ["Hoop, geduld en gebed", "Geloof, hoop en liefde", "Vasten, bidden en geven", "Rust, stilte en geduld"],
            correct: "Hoop, geduld en gebed",
            bijbelplaats: "Romeinen 12:12"
        },
        {
            vraag: "Waarover waren de gelovigen in Rome het met elkaar oneens?",
            antwoorden: ["Over wat je wel en niet mocht eten, en welke dagen bijzonder waren", "Over wie de leider van de gemeente moest zijn na Paulus", "Over hoe laat de samenkomst moest beginnen", "Over de vraag of Jezus echt was opgestaan"],
            correct: "Over wat je wel en niet mocht eten, en welke dagen bijzonder waren",
            bijbelplaats: "Romeinen 14:2-6"
        },
        {
            vraag: "Waarom wilde Paulus zo graag naar de christenen in Rome toe?",
            antwoorden: ["Om er vakantie te vieren", "Om te controleren of ze het wel goed deden", "Om elkaar in het geloof te bemoedigen", "Voor zijn werk, omdat hij daar veel meer kon verkopen"],
            correct: "Om elkaar in het geloof te bemoedigen",
            bijbelplaats: "Romeinen 1:11-12"
        },
        {
            vraag: "Wat zegt Paulus tegen iemand die snel een ander veroordeelt?",
            antwoorden: ["Bedenk dat je zelf ook doet wat je de ander verwijt", "Je mag iedereen veroordelen, als je zelf maar niks fout doet", "Wijs de ander streng terecht waar anderen bij zijn", "Vertel aan iedereen wat die ander verkeerd deed"],
            correct: "Bedenk dat je zelf ook doet wat je de ander verwijt",
            bijbelplaats: "Romeinen 2:1"
        },
        {
            vraag: "Paulus grijpt in Romeinen 6 naar een hard beeld voor hoe mensen aan iets vastzitten. Welk beeld gebruikt hij?",
            antwoorden: ["Slaaf zijn: je bent slaaf van de zonde", "Vastzitten in diepe modder", "Schuldenaar zijn die niet kan terugbetalen", "Ziek zijn en beter moeten worden"],
            correct: "Slaaf zijn: je bent slaaf van de zonde",
            bijbelplaats: "Romeinen 6:16-22"
        },
        {
            vraag: "Paulus schrijft wat Jezus nu voor ons doet bij God. Wat is dat?",
            antwoorden: ["Hij is ons vergeten", "Hij komt voor ons op", "Hij klaagt ons aan", "Hij houdt Zich afzijdig"],
            correct: "Hij komt voor ons op",
            bijbelplaats: "Romeinen 8:34"
        },
        {
            vraag: "Wat schrijft Paulus over vrede met andere mensen?",
            antwoorden: ["Sluit alleen vrede met de mensen die jij zelf aardig vindt en vertrouwt", "Probeer met iedereen in vrede te leven, voor zover het van jou afhangt", "Praat liever met niemand, dan krijg je ook geen ruzie", "Vrede is niet belangrijk, als je maar gelijk krijgt"],
            correct: "Probeer met iedereen in vrede te leven, voor zover het van jou afhangt",
            bijbelplaats: "Romeinen 12:18"
        },
        {
            vraag: "Paulus zegt: laat de daden van het donker achter je en leef in het licht. Wat bedoelt hij daarmee?",
            antwoorden: ["Doe verkeerde dingen liever in het geheim", "Slaap zoveel mogelijk, dan doe je ook niets verkeerd", "Leef eerlijk en goed, alsof het klaarlichte dag is", "Blijf binnen tot het buiten weer licht wordt"],
            correct: "Leef eerlijk en goed, alsof het klaarlichte dag is",
            bijbelplaats: "Romeinen 13:12"
        },
        {
            vraag: "Paulus vergelijkt de gelovigen met één lichaam dat uit veel delen bestaat. Wat zegt hij over die delen?",
            antwoorden: ["Ze hebben niet allemaal dezelfde taak", "Ze zijn allemaal even sterk", "Ze kunnen ook los van elkaar verder", "Ze moeten allemaal hetzelfde doen"],
            correct: "Ze hebben niet allemaal dezelfde taak",
            bijbelplaats: "Romeinen 12:4-5"
        },
        {
            vraag: "Paulus noemt zichzelf meteen in de eerste zin een \"apostel\". Wat betekent dat woord?",
            antwoorden: ["Iemand die wordt uitgezonden met een opdracht", "Iemand die de heilige boeken uit zijn hoofd geleerd heeft", "Iemand die voorgaat in het gebed", "Iemand die als eerste ging geloven"],
            correct: "Iemand die wordt uitgezonden met een opdracht",
            bijbelplaats: "Romeinen 1:1",
            uitleg: "Het woord komt van het Griekse apostellein: uitzenden. Een apostel was dus een gezant. Hij sprak met het gezag van degene die hem stuurde, en zijn boodschap was niet zijn eigen mening. Paulus zegt in dezelfde zin ook dat hij is uitverkoren om het evangelie van God te verkondigen."
        },
        {
            vraag: "Had Paulus de christenen in Rome al bezocht toen hij de brief aan de Romeinen schreef?",
            antwoorden: ["Nee, maar hij wilde er graag heen", "Ja, hij had de gemeente in Rome zelf opgericht", "Ja, hij was er geboren en opgegroeid", "Nee, en hij wilde er nooit heen"],
            correct: "Nee, maar hij wilde er graag heen",
            bijbelplaats: "Romeinen 1:10-13"
        }
    ],
    expert: [
        {
            vraag: "In Romeinen 11 vergelijkt Paulus Gods volk met een olijfboom. Wat bedoelt hij als hij zegt dat gelovigen uit andere volken als \"wilde takken\" worden geënt?",
            antwoorden: ["Ook mensen die geen Jood zijn, krijgen deel aan wat God aan Israël beloofde", "Alleen Joden kunnen echt bij God horen", "De oude takken, Israël, tellen niet meer mee", "Paulus had zich vergist, hij bedoelde iets anders"],
            correct: "Ook mensen die geen Jood zijn, krijgen deel aan wat God aan Israël beloofde",
            bijbelplaats: "Romeinen 11:17-24",
            uitleg: "Enten doe je bij bomen: je snijdt een tak van de ene boom en zet die vast in een inkeping van een andere boom. De tak groeit dan mee en leeft van de wortels van die boom. Zo krijgen mensen die geen Jood zijn deel aan de wortel waaruit Israël leeft: Gods beloften."
        },
        {
            vraag: "Voor werk krijg je loon. Maar Gods vergeving is geen loon, zegt Paulus. Wat is het dan?",
            antwoorden: ["Iets wat je krijgt nadat je er heel lang voor hebt gewerkt", "Iets wat je koopt als je genoeg geld gespaard hebt", "Een geschenk dat je krijgt door op God te vertrouwen", "Een ruil: jij brengt God een offer en Hij geeft je vergeving terug"],
            correct: "Een geschenk dat je krijgt door op God te vertrouwen",
            bijbelplaats: "Romeinen 4:4-8"
        },
        {
            vraag: "Wat raadt Paulus aan over hoe je over jezelf denkt?",
            antwoorden: ["Denk dat je beter bent dan anderen", "Denk dat je alles alleen kunt", "Denk dat je nooit fouten maakt", "Denk niet te hoog van jezelf"],
            correct: "Denk niet te hoog van jezelf",
            bijbelplaats: "Romeinen 12:3"
        },
        {
            vraag: "Waarom moet je een ander niet te snel veroordelen, zegt Paulus?",
            antwoorden: ["Omdat je eerst een lijstje moet maken van alles wat hij fout deed", "Omdat anderen toch nooit zullen veranderen", "Omdat we allemaal eens voor God zullen staan", "Omdat andere mensen jou anders ook zullen veroordelen"],
            correct: "Omdat we allemaal eens voor God zullen staan",
            bijbelplaats: "Romeinen 14:10-12"
        },
        {
            vraag: "Waar wilde Paulus het liefst het goede nieuws brengen?",
            antwoorden: ["Alleen waar hij al bekend was", "Alleen in zijn eigen stad", "Op plekken waar mensen nog nooit van Christus hadden gehoord", "Overal waar hij kwam, zolang er maar veel mensen woonden"],
            correct: "Op plekken waar mensen nog nooit van Christus hadden gehoord",
            bijbelplaats: "Romeinen 15:20"
        },
        {
            vraag: "Paulus wilde naar een ver land reizen en onderweg de christenen in Rome bezoeken. Naar welk land wilde hij?",
            antwoorden: ["Spanje", "Egypte", "Griekenland", "Gallië"],
            correct: "Spanje",
            bijbelplaats: "Romeinen 15:24, 28"
        },
        {
            vraag: "Aan het eind van zijn brief beveelt Paulus een vrouw aan die Febe heet. Zij diende de gemeente en was nu op reis naar Rome, waarschijnlijk met deze brief in haar hand. Wat vraagt Paulus aan de Romeinen?",
            antwoorden: ["Ontvang haar goed en help haar met alles wat ze nodig heeft", "Onderzoek eerst of ze wel te vertrouwen is", "Vraag haar eerst om te bewijzen dat ze echt gelovig is", "Laat haar buiten de stad wachten tot Paulus komt"],
            correct: "Ontvang haar goed en help haar met alles wat ze nodig heeft",
            bijbelplaats: "Romeinen 16:1-2",
            kist: false
        },
        {
            vraag: "Paulus vraagt de gemeente in Rome een echtpaar te groeten dat met hem had samengewerkt. Welk echtpaar is dat?",
            antwoorden: ["Maria en Jozef", "Zacharias en Elisabet", "Priscilla en Aquila", "Abraham en Sara"],
            correct: "Priscilla en Aquila",
            bijbelplaats: "Romeinen 16:3 · Handelingen 18:2"
        },
        {
            vraag: "Paulus liet zijn brief aan de Romeinen opschrijven door een schrijver die Tertius heette. Aan het eind van de brief doet Tertius iets bijzonders. Wat is dat?",
            antwoorden: ["Hij schrijft er even zijn eigen groet tussen", "Hij zet zijn handtekening onder de brief", "Hij vraagt Paulus om betaling", "Hij weigert het laatste stuk op te schrijven"],
            correct: "Hij schrijft er even zijn eigen groet tussen",
            bijbelplaats: "Romeinen 16:22"
        },
        {
            vraag: "Helemaal aan het eind van zijn brief aan de Romeinen schrijft Paulus dat God iets voor de gelovigen kan doen. Wat is dat?",
            antwoorden: ["Hij kan hen sterk maken in het geloof", "Hij kan hen machtiger maken dan alle koningen", "Hij kan hen beroemd maken", "Hij kan hen de baas maken"],
            correct: "Hij kan hen sterk maken in het geloof",
            bijbelplaats: "Romeinen 16:25"
        },
        {
            vraag: "Paulus noemt zijn boodschap het \"evangelie\", een woord dat toen al bestond. Wat betekende het in de gewone taal?",
            antwoorden: ["Goed nieuws dat een bode kwam brengen, zoals een overwinning", "Een boek waarin het leven van een groot en machtig man beschreven werd", "Een gebed dat de priesters in de tempel uitspraken", "Een lied dat soldaten zongen als ze naar huis gingen"],
            correct: "Goed nieuws dat een bode kwam brengen, zoals een overwinning",
            bijbelplaats: "Romeinen 1:1; 10:15 · Jesaja 52:7",
            uitleg: "Als een leger had gewonnen, stuurde men een bode met het goede nieuws. Ook blijde berichten over de keizer heetten zo: in de provincie Asia noemde men de verjaardag van keizer Augustus zelfs het begin van het goede nieuws voor de wereld. Paulus kende het woord ook uit zijn eigen Bijbel. De profeet Jesaja schrijft over een bode die over de bergen komt aanlopen met het goede nieuws van vrede en redding, en Paulus haalt die woorden in deze brief zelf aan."
        },
        {
            vraag: "Paulus schrijft: groet elkaar met een heilige kus. Wat was dat?",
            antwoorden: ["Een kus als begroeting, als teken dat ze één familie waren", "Een zegen die alleen een oudste mocht geven", "Een kus op de boekrol voor het voorlezen", "Een kus op de hand van een koning, uit eerbied"],
            correct: "Een kus als begroeting, als teken dat ze één familie waren",
            bijbelplaats: "Romeinen 16:16",
            uitleg: "In de tijd van Paulus begroetten familieleden en goede vrienden elkaar met een kus, zoals wij een hand geven of zwaaien. Voor ons klinkt dat vreemd, en dat mag ook. Gewoontes verschillen nu eenmaal per land en per tijd: in Engeland rijdt iedereen links, en dat vinden wij raar — terwijl een Engels kind het net zo raar vindt dat wij rechts rijden. Geen van beide is beter of slechter, het is gewoon anders.\n\nRond de Middellandse Zee is de begroetingskus tot op vandaag heel gewoon. Paulus noemt hem een heilige kus: de gelovigen mochten elkaar begroeten als familie, want in Christus waren ze broers en zussen geworden. In de eerste kerken kreeg die kus al snel een vaste plek in de viering. Daar komt de vredeswens vandaan, die je in veel kerken nog steeds tegenkomt. In Nederland geven de mensen elkaar in de kerk meestal een hand, en in pinkster- en evangelische gemeenten omhelzen ze elkaar vaak."
        },
        {
            vraag: "Paulus sluit een zin af met \"Amen\". Dat woord komt uit het Hebreeuws. Wat betekent het?",
            antwoorden: ["Zo is het, het staat vast", "Hoera, het is feest", "Wij hopen het, maar zeker is het niet", "Tot ziens, tot de volgende keer"],
            correct: "Zo is het, het staat vast",
            bijbelplaats: "Romeinen 1:25",
            uitleg: "Amen komt van een Hebreeuws woord dat \"vast\" en \"betrouwbaar\" betekent. Wie amen zegt, zegt: zo is het, dit is waar. Na een gebed betekent het ook: zo zij het, laat het zo gebeuren."
        },
        {
            vraag: "Paulus schrijft dat gelovigen door God zijn aangenomen als kinderen. In het Romeinse Rijk bestond dat ook echt. Wat betekende het als iemand werd aangenomen?",
            antwoorden: ["Hij kreeg dezelfde naam en dezelfde erfenis als een eigen zoon", "Hij mocht in huis wonen, maar erfde niets", "Hij bleef bediende, maar werd beter behandeld", "Hij kreeg een nieuwe naam, maar moest het huis verlaten"],
            correct: "Hij kreeg dezelfde naam en dezelfde erfenis als een eigen zoon",
            bijbelplaats: "Romeinen 8:15-17",
            uitleg: "Adoptie was in het Romeinse Rijk een echte, wettelijke handeling, en die ging ver. De aangenomen zoon kreeg de naam van zijn nieuwe vader en werd erfgenaam naast de eigen zonen: in de wet was er geen verschil meer tussen hem en een zoon die in het gezin geboren was. Paulus trekt zelf die lijn: wie kind van God is, is ook erfgenaam. Het beeld zegt iets over hoe vast die verhouding ligt."
        },
        {
            vraag: "Paulus schrijft dat alles wat vroeger is opgeschreven, er is om ons hoop te geven. Welk deel van de Bijbel bedoelt hij?",
            antwoorden: ["De boeken van het Oude Testament", "De vier evangeliën", "De brieven van de apostelen", "De woorden van Jezus zelf"],
            correct: "De boeken van het Oude Testament",
            bijbelplaats: "Romeinen 15:4"
        },
        {
            vraag: "Paulus schrijft: wees niet traag in je ijver. Wat moet je in plaats daarvan zijn?",
            antwoorden: ["Vurig van geest", "Sterk van arm", "Snel van tong", "Wijs van hoofd"],
            correct: "Vurig van geest",
            bijbelplaats: "Romeinen 12:11"
        }
    ]
};

// =====================================================================
// Handelingen — vragenpool (79 vragen: beginner 18, advanced 30, expert 31)
// Formaat gelijk aan de evangeliën: vraag / antwoorden / correct /
// bijbelplaats. vragenData bestaat hier al, dus toevoegen mag.
// =====================================================================
vragenData["Handelingen"] = {
    beginner: [
        {
            vraag: "Waarover gaat het boek Handelingen vooral?",
            antwoorden: ["Over hoe het goede nieuws over Jezus zich verspreidde", "Over de schepping van de wereld", "Over de profeten die het volk lang vóór de tijd van Jezus waarschuwden", "Over de tien geboden"],
            correct: "Over hoe het goede nieuws over Jezus zich verspreidde",
            bijbelplaats: "Handelingen 1:8"
        },
        {
            vraag: "Wat gebeurde er met Jezus aan het begin van Handelingen?",
            antwoorden: ["Hij werd geboren in Betlehem", "Hij werd gedoopt in de Jordaan", "Hij ging omhoog naar de hemel", "Hij liep over het water"],
            correct: "Hij ging omhoog naar de hemel",
            bijbelplaats: "Handelingen 1:9 · Lucas 24:50-51"
        },
        {
            vraag: "Op de Pinksterdag kregen de leerlingen iets bijzonders. Jezus had gezegd dat ze daar in Jeruzalem op moesten wachten. Wat kregen zij die dag?",
            antwoorden: ["De Heilige Geest", "Een nieuwe boot om mee te vissen", "Een mooie mantel", "Een boekrol met alle woorden van Jezus"],
            correct: "De Heilige Geest",
            bijbelplaats: "Handelingen 1:4-5; 2:1-4"
        },
        {
            vraag: "Saulus, de latere Paulus, was eerst fel tégen de christenen. Wat gebeurde er onderweg naar Damascus?",
            antwoorden: ["Hij verdwaalde in de woestijn", "Hij viel in een diepe slaap", "Hij ontmoette Jezus in een licht uit de hemel en ging in Hem geloven", "Hij werd door rovers overvallen en beroofd"],
            correct: "Hij ontmoette Jezus in een licht uit de hemel en ging in Hem geloven",
            bijbelplaats: "Handelingen 9:3-6; 22:6-10; 26:12-18"
        },
        {
            vraag: "Na Zijn opstanding liet Jezus Zich nog een hele tijd aan Zijn leerlingen zien en sprak Hij met hen over het koninkrijk van God. Hoeveel dagen duurde dat?",
            antwoorden: ["Drie dagen", "Honderd dagen", "Veertig dagen", "Zeven dagen"],
            correct: "Veertig dagen",
            bijbelplaats: "Handelingen 1:3"
        },
        {
            vraag: "Sommige leiders werden boos en zeiden dat de apostelen moesten stoppen met vertellen over Jezus. Wat deden Petrus en de anderen?",
            antwoorden: ["Ze stopten er meteen mee", "Ze verstopten zich en verschenen niet meer in het openbaar", "Ze bleven toch elke dag over Jezus vertellen", "Ze verhuisden naar een ander land"],
            correct: "Ze bleven toch elke dag over Jezus vertellen",
            bijbelplaats: "Handelingen 5:29, 42"
        },
        {
            vraag: "In de dagen vóór Pinksteren kwamen de leerlingen steeds bij elkaar. Wat deden ze dan vaak samen?",
            antwoorden: ["Ze gingen terug naar hun dorp in Galilea", "Ze bleven eensgezind bidden", "Ze gingen vaak met elkaar discussiëren", "Ze namen de tijd om uit te rusten"],
            correct: "Ze bleven eensgezind bidden",
            bijbelplaats: "Handelingen 1:14"
        },
        {
            vraag: "Petrus kreeg een bijzonder visioen van een groot laken vol allerlei dieren. Wat leerde God hem daarmee?",
            antwoorden: ["Dat hij beter voor zichzelf moest zorgen en meer moest eten", "Dat hij ook bij mensen die geen Jood waren, mocht binnengaan en met hen eten", "Dat hij zelf voedsel moest gaan verbouwen", "Dat hij alleen nog groenten mocht eten"],
            correct: "Dat hij ook bij mensen die geen Jood waren, mocht binnengaan en met hen eten",
            bijbelplaats: "Handelingen 10:9-15, 28; 11:3",
            uitleg: "Volgens de wet van Mozes mocht een Jood sommige dieren niet eten. Joden hielden zich daar trouw aan, en omdat het eten bij niet-Joden niet volgens die regels was, gingen ze niet bij hen aan tafel. In het visioen zei God dat Petrus die dieren nu wél mocht eten. Kort daarna werd Petrus uitgenodigd door Cornelius, een Romeinse officier. Hij ging bij hem binnen, vertelde hem over Jezus en bleef er nog een paar dagen. Zo begreep Petrus dat het goede nieuws ook bedoeld was voor mensen die geen Jood waren."
        },
        {
            vraag: "In een stad in Samaria vertelde Filippus over Jezus en genas hij zieke mensen. Hoe reageerde die stad?",
            antwoorden: ["De mensen werden boos", "Niemand luisterde naar hem", "Er was grote blijdschap", "Ze stuurden hem weg"],
            correct: "Er was grote blijdschap",
            bijbelplaats: "Handelingen 8:5-8",
            uitleg: "Deze Filippus is niet de apostel, maar een van de zeven mannen die gekozen werden om het eten eerlijk te verdelen, net als Stefanus."
        },
        {
            vraag: "Paulus verdedigde zich als gevangene tegenover koning Agrippa en vertelde hem over Jezus. Agrippa reageerde met een bekende zin. Wat zei hij?",
            antwoorden: ["Straks overtuig je me nog om christen te worden", "Ik heb nog nooit zo'n goede verdediging gehoord", "Breng hem terug naar zijn cel", "Ik geloof er geen woord van"],
            correct: "Straks overtuig je me nog om christen te worden",
            bijbelplaats: "Handelingen 26:28"
        },
        {
            vraag: "In de stad Lydda trof Petrus een man aan, Eneas, die al acht jaar verlamd op bed lag. Wat zei Petrus tegen hem?",
            antwoorden: ["Kom morgen maar terug", "Jezus Christus geneest je, sta op", "Ik kan niets voor je doen", "Roep eerst een dokter"],
            correct: "Jezus Christus geneest je, sta op",
            bijbelplaats: "Handelingen 9:33-34"
        },
        {
            vraag: "Na de schipbreuk bij Malta bleef Paulus nog een tijd op het eiland. Wat deed hij daar voor de mensen?",
            antwoorden: ["Hij bouwde een nieuw schip", "Hij vertrok meteen met het eerste schip dat langskwam", "Hij bad voor zieke mensen, legde hun de handen op, en ze werden genezen", "Hij bleef op het strand liggen"],
            correct: "Hij bad voor zieke mensen, legde hun de handen op, en ze werden genezen",
            bijbelplaats: "Handelingen 28:8-9"
        },
        {
            vraag: "Wat was de taak van Paulus en Barnabas toen de Heilige Geest hen uitzond?",
            antwoorden: ["Naar andere landen reizen om over Jezus te vertellen", "Een nieuwe tempel bouwen in Antiochië", "Soldaat worden in het leger van de keizer", "In Jeruzalem blijven om daar de grote tempel te bewaken"],
            correct: "Naar andere landen reizen om over Jezus te vertellen",
            bijbelplaats: "Handelingen 13:2-4"
        },
        {
            vraag: "De leerlingen waren op de Pinksterdag bij elkaar in één huis. Opeens was er iets te horen én iets te zien. Wat was dat?",
            antwoorden: ["Regen en onweer", "Muziek en gezang", "Een geluid als van een harde wind en tongen als van vuur", "Een aardbeving die het hele huis flink deed schudden"],
            correct: "Een geluid als van een harde wind en tongen als van vuur",
            bijbelplaats: "Handelingen 2:2-3"
        },
        {
            vraag: "Waar is Paulus aan het eind van het boek Handelingen?",
            antwoorden: ["In Jeruzalem", "Terug op reis door de steden van Klein-Azië", "In Rome, waar hij de mensen over Jezus vertelt", "Terug in zijn geboorteplaats Tarsus"],
            correct: "In Rome, waar hij de mensen over Jezus vertelt",
            bijbelplaats: "Handelingen 28:30-31"
        },
        {
            vraag: "De eerste christenen kozen zeven mannen uit om te helpen, zodat het eten eerlijk werd verdeeld onder de weduwen. Wie was een van hen?",
            antwoorden: ["Marcus", "Paulus", "Stefanus", "Lucas"],
            correct: "Stefanus",
            bijbelplaats: "Handelingen 6:1-5"
        },
        {
            vraag: "Op zijn reizen nam Paulus een jonge helper mee die in Jezus geloofde. Hoe heette hij?",
            antwoorden: ["Tomas", "Timoteüs", "Judas", "Zacheüs"],
            correct: "Timoteüs",
            bijbelplaats: "Handelingen 16:1-3"
        },
        {
            vraag: "Saulus, die later Paulus werd genoemd, moest vluchten uit Damascus. Hoe kwam hij de stad uit?",
            antwoorden: ["Door een poort die open stond", "Via een geheime tunnel onder de stadsmuur", "In een mand werd hij over de muur naar beneden gelaten", "Over een brug, waar hij ongezien kon ontsnappen"],
            correct: "In een mand werd hij over de muur naar beneden gelaten",
            bijbelplaats: "Handelingen 9:23-25 · 2 Korintiërs 11:32-33"
        }
    ],
    advanced: [
        {
            vraag: "Wie schreef het boek Handelingen?",
            antwoorden: ["Petrus", "Lucas", "Paulus", "Marcus"],
            correct: "Lucas",
            bijbelplaats: "Handelingen 1:1 · Lucas 1:3",
            uitleg: "Lucas noemt zijn naam nergens. Maar Handelingen is, net als het evangelie van Lucas, gericht aan Theofilus, en verwijst naar \"mijn eerste boek\" (Handelingen 1:1). Het zijn dus twee delen van één verhaal. Al vroeg schreven de eerste christenen beide boeken toe aan Lucas, de arts die met Paulus meereisde."
        },
        {
            vraag: "Wat konden de leerlingen ineens doen toen ze de Heilige Geest kregen?",
            antwoorden: ["Onzichtbaar worden", "In andere talen spreken", "Vliegen als een vogel", "In de toekomst kijken"],
            correct: "In andere talen spreken",
            bijbelplaats: "Handelingen 2:4"
        },
        {
            vraag: "Wie hield op de Pinksterdag een grote toespraak voor de menigte?",
            antwoorden: ["Petrus", "Paulus", "Lucas", "Tomas"],
            correct: "Petrus",
            bijbelplaats: "Handelingen 2:14"
        },
        {
            vraag: "In de eerste helft van Handelingen heet Paulus nog anders. Welke naam gebruikt Lucas daar voor hem?",
            antwoorden: ["Simon", "Saulus", "Silas", "Stefanus"],
            correct: "Saulus",
            bijbelplaats: "Handelingen 13:9",
            uitleg: "Paulus had twee namen: de Joodse naam Saulus en de Romeinse naam Paulus. Lucas noemt hem eerst Saulus, en vanaf Handelingen 13:9 — \"Saulus, die ook Paulus heet\" — alleen nog Paulus. Hij kreeg de naam Paulus dus niet bij zijn bekering, zoals vaak gedacht wordt."
        },
        {
            vraag: "Petrus zat gevangen. Wat gebeurde er 's nachts in de gevangenis?",
            antwoorden: ["Hij groef zelf een tunnel, waardoor hij kon ontsnappen", "Hij bleef daar voorgoed", "Een engel hielp hem ontsnappen", "Hij maakte ruzie met de wachters"],
            correct: "Een engel hielp hem ontsnappen",
            bijbelplaats: "Handelingen 12:7-10"
        },
        {
            vraag: "Vanuit welke stad vertrok Paulus op zijn drie grote zendingsreizen?",
            antwoorden: ["Antiochië", "Jeruzalem", "Damascus", "Tarsus"],
            correct: "Antiochië",
            bijbelplaats: "Handelingen 13:1-3; 15:35-40; 18:22-23"
        },
        {
            vraag: "Toen Jezus omhoogging naar de hemel, stonden er opeens twee mannen in witte kleren bij de leerlingen. Wat was hun boodschap?",
            antwoorden: ["Dat ze Jezus nooit meer zouden zien", "Dat Jezus op een dag net zo terug zou komen", "Dat ze meteen moesten verhuizen", "Dat ze het geheim moesten houden"],
            correct: "Dat Jezus op een dag net zo terug zou komen",
            bijbelplaats: "Handelingen 1:10-11"
        },
        {
            vraag: "Hoe leefden de allereerste christenen met elkaar?",
            antwoorden: ["Ze kwamen maar af en toe bijeen, op de sabbat", "Ze woonden ver uit elkaar", "Ze deelden alles en kwamen vaak samen", "Ze spraken nooit af"],
            correct: "Ze deelden alles en kwamen vaak samen",
            bijbelplaats: "Handelingen 2:44-46"
        },
        {
            vraag: "Bij de tempelpoort zat een man die niet kon lopen. Wat deed Petrus voor hem?",
            antwoorden: ["Hij gaf hem een goudstuk", "Hij liep voorbij", "Hij stuurde hem door naar de priesters in de tempel", "Hij genas hem in de naam van Jezus"],
            correct: "Hij genas hem in de naam van Jezus",
            bijbelplaats: "Handelingen 3:6-8"
        },
        {
            vraag: "Filippus ontmoette een man uit Ethiopië die in zijn wagen uit de boekrol van de profeet Jesaja las, maar het niet begreep. Hoe hielp Filippus hem?",
            antwoorden: ["Hij legde uit dat het over Jezus ging en doopte hem", "Hij gaf hem een eigen boekrol mee voor onderweg", "Hij bracht hem naar de apostelen in Jeruzalem", "Hij las de boekrol voor, maar legde er verder niets over uit"],
            correct: "Hij legde uit dat het over Jezus ging en doopte hem",
            bijbelplaats: "Handelingen 8:30-38"
        },
        {
            vraag: "Cornelius was een Romeinse legerofficier. Wat leerde Petrus door hem?",
            antwoorden: ["Dat het goede nieuws alleen voor Joden is", "Dat het goede nieuws óók voor niet-Joden is", "Dat Cornelius soldaat moest blijven", "Dat Romeinse soldaten geen christen mogen worden"],
            correct: "Dat het goede nieuws óók voor niet-Joden is",
            bijbelplaats: "Handelingen 10:34-35"
        },
        {
            vraag: "In Filippi zaten Paulus en Silas gevangen. Na de aardbeving moest de gevangenbewaarder een keuze maken. Waarvoor koos hij?",
            antwoorden: ["Hij liep boos weg", "Hij ging in Jezus geloven en liet zich dopen", "Hij sloot de deuren weer", "Hij vluchtte uit angst de stad uit, ver bij de gevangenis vandaan"],
            correct: "Hij ging in Jezus geloven en liet zich dopen",
            bijbelplaats: "Handelingen 16:30-34"
        },
        {
            vraag: "Op zijn reis naar Rome kwam Paulus in een zware storm op zee. Wat gebeurde er met het schip en de mensen?",
            antwoorden: ["Paulus bad, de storm ging liggen en ze voeren verder naar Rome", "De mast brak, maar ze roeiden het schip zelf naar de kust van Italië", "Het schip verging, maar alle mensen kwamen veilig aan land", "Ze wisten het schip nog net veilig de haven binnen te varen"],
            correct: "Het schip verging, maar alle mensen kwamen veilig aan land",
            bijbelplaats: "Handelingen 27:41-44"
        },
        {
            vraag: "In Athene vond Paulus een altaar met het opschrift \"voor een onbekende god\". Wat deed hij daarmee?",
            antwoorden: ["Hij gebruikte het om te vertellen wie die onbekende God echt is", "Hij liet op diezelfde plek meteen een nieuw altaar voor de ware God bouwen", "Hij liep er zwijgend aan voorbij", "Hij begon die onbekende god zelf te aanbidden"],
            correct: "Hij gebruikte het om te vertellen wie die onbekende God echt is",
            bijbelplaats: "Handelingen 17:22-23"
        },
        {
            vraag: "Stefanus werd gestenigd omdat hij over Jezus vertelde. Wat bad hij voor de mensen die hem stenigden?",
            antwoorden: ["Heer, reken hun deze zonde niet aan", "Heer, straf hen voor wat zij doen", "Heer, maak dat zij spijt krijgen", "Heer, laat hen nooit vergeten wat hier gebeurd is"],
            correct: "Heer, reken hun deze zonde niet aan",
            bijbelplaats: "Handelingen 7:59-60"
        },
        {
            vraag: "Een tovenaar, Simon, zag dat mensen de Heilige Geest ontvingen als de apostelen hun de handen oplegden. Hij bood geld om dat ook te kunnen. Wat zei Petrus tegen hem?",
            antwoorden: ["Dat hij meer moest betalen", "Dat Gods gave nooit met geld te koop is", "Dat hij het geld eerst aan de armen moest geven", "Dat hij later terug moest komen, na overleg met de andere apostelen"],
            correct: "Dat Gods gave nooit met geld te koop is",
            bijbelplaats: "Handelingen 8:9, 18-20"
        },
        {
            vraag: "Op het eiland Malta beet er een gevaarlijke slang in Paulus' hand. Wat gebeurde er met hem?",
            antwoorden: ["Zijn hand zwol op, precies zoals de eilanders al verwachtten", "Hij viel flauw en moest dagenlang in bed blijven", "Er gebeurde niets: hij bleef ongedeerd", "Hij werd zo ziek dat hij er bijna aan doodging"],
            correct: "Er gebeurde niets: hij bleef ongedeerd",
            bijbelplaats: "Handelingen 28:3-6"
        },
        {
            vraag: "Wie stuurde Filippus naar de eenzame weg door de woestijn, waar hij de man uit Ethiopië ontmoette?",
            antwoorden: ["De keizer", "Petrus", "Een engel van de Heer", "De hogepriester in Jeruzalem"],
            correct: "Een engel van de Heer",
            bijbelplaats: "Handelingen 8:26"
        },
        {
            vraag: "Omdat Paulus een Romeins burger was, mocht hij iets bijzonders vragen. Wat vroeg hij?",
            antwoorden: ["Om in Jeruzalem door de Joodse raad berecht te worden", "Om met rust gelaten te worden", "Om zijn zaak door de keizer in Rome te laten behandelen", "Om met een schip naar zijn geboortestad Tarsus te mogen"],
            correct: "Om zijn zaak door de keizer in Rome te laten behandelen",
            bijbelplaats: "Handelingen 25:11"
        },
        {
            vraag: "De wijze leraar Gamaliël sprak de Joodse raad toe over de apostelen. Wat was zijn advies?",
            antwoorden: ["Laat hen met rust; als het van God komt, houd je het toch niet tegen", "Verbied hun voorgoed om ooit nog ergens over Jezus te spreken", "Stuur hen het land uit", "Doe net of ze niet bestaan"],
            correct: "Laat hen met rust; als het van God komt, houd je het toch niet tegen",
            bijbelplaats: "Handelingen 5:34-39"
        },
        {
            vraag: "Paulus werkte zelf hard, zodat hij niemand tot last zou zijn. Wat was zijn beroep?",
            antwoorden: ["Tentenmaker", "Visser", "Timmerman", "Herder"],
            correct: "Tentenmaker",
            bijbelplaats: "Handelingen 18:3; 20:34 · 1 Tessalonicenzen 2:9"
        },
        {
            vraag: "In Troas kwamen de gelovigen met Paulus samen \"op de eerste dag van de week\". Welke dag was dat?",
            antwoorden: ["De zondag, de dag na de sabbat, waarop Jezus was opgestaan", "De maandag, het begin van de werkweek", "De zaterdag, dezelfde dag als de sabbat", "De vrijdagavond, als de sabbat begon"],
            correct: "De zondag, de dag na de sabbat, waarop Jezus was opgestaan",
            bijbelplaats: "Handelingen 20:7",
            uitleg: "De Joodse week telde geen namen maar nummers: de eerste dag, de tweede dag, en zo verder tot de sabbat. De eerste dag van de week is dus wat wij zondag noemen. De eerste christenen bleven aanvankelijk gewoon op de sabbat naar de synagoge gaan, maar kwamen daarnaast op die eerste dag bijeen om brood te breken — de dag waarop Jezus was opgestaan.\n\nPaulus praatte die avond tot na middernacht door. Lucas vertelt er zelf bij waarom: Paulus wilde de volgende ochtend vertrekken, en dit was zijn laatste avond met de gemeente."
        },
        {
            vraag: "In Antiochië werden de leerlingen voor het eerst \"christenen\" genoemd. Wat voor stad was dat?",
            antwoorden: ["Een grote handelsstad met Joden en niet-Joden in één gemeente", "Een klein bergdorp waar alleen Joodse families woonden", "De tweede stad van het land, na Jeruzalem", "Een stad in Egypte, aan de monding van de Nijl"],
            correct: "Een grote handelsstad met Joden en niet-Joden in één gemeente",
            bijbelplaats: "Handelingen 11:26",
            uitleg: "Antiochië lag in de Romeinse provincie Syrië, in wat nu het zuiden van Turkije is, en was met een paar honderdduizend inwoners na Rome en Alexandrië de derde stad van het rijk. Er woonden veel Joden, maar ook Grieken en Syriërs door elkaar. In de gemeente daar kwamen Joden en niet-Joden samen (Handelingen 11:20-21). Waarom de leerlingen juist daar voor het eerst christenen werden genoemd, vertelt Lucas niet.\n\nVanuit Antiochië vertrok Paulus later op zijn grote zendingsreizen."
        },
        {
            vraag: "De eerste gelovigen hadden \"alles gemeenschappelijk\". Wat betekende dat in de praktijk?",
            antwoorden: ["Wie bezit had, verkocht het als er iemand tekortkwam", "Niemand mocht nog iets bezitten, alles moest weg", "Ze woonden allemaal samen in één groot huis", "Ze deelden alleen het brood bij de maaltijd"],
            correct: "Wie bezit had, verkocht het als er iemand tekortkwam",
            bijbelplaats: "Handelingen 2:44-45",
            uitleg: "Er kwam geen regel dat je alles moest afstaan. Wat er gebeurde, was praktischer: wie een stuk grond of een huis over had, verkocht het als er iemand tekortkwam, en legde de opbrengst aan de voeten van de apostelen. Zij deelden het uit aan wie iets nodig had (Handelingen 4:34-35). Later in Handelingen zegt Petrus tegen Ananias dat het bezit van hem was geweest en dat hij het had mogen houden. Het bijzondere zat dus niet in een verplichting, maar in de vanzelfsprekendheid: niemand liet een ander tekortkomen.\n\nEr stond ook iets tegenover. Wie kon meewerken, werkte mee: Paulus schrijft later aan de gemeente in Tessalonica dat wie niet wíl werken, ook niet mag eten. Maar voor wie het niet kón — ouderen, zieken, weduwen zonder familie — zorgde de gemeente juist wel.\n\nDaar ging het in Handelingen 6 zelfs mis, toen sommige weduwen bij het uitdelen werden overgeslagen; daarom werden er zeven mannen aangewezen die het eerlijk gingen verdelen."
        },
        {
            vraag: "De apostelen legden de zeven mannen de handen op. Wat betekende dat gebaar?",
            antwoorden: ["Iemand aanwijzen voor een taak en hem daarbij zegenen", "Controleren of iemand gezond was", "Iemand welkom heten in de gemeente", "Iemand vergeving schenken voor zijn fouten"],
            correct: "Iemand aanwijzen voor een taak en hem daarbij zegenen",
            bijbelplaats: "Handelingen 6:6",
            uitleg: "Handen opleggen was een oud gebaar met twee betekenissen: iemand zegenen, en iemand aanwijzen voor een taak. In het Oude Testament legt Mozes zijn handen op Jozua als die zijn opvolger wordt. In de eerste gemeente gebeurde het bij het uitzenden van Paulus en Barnabas, en hier bij de zeven mannen. Het gebaar maakte zichtbaar wat er gebeurde: dit is niet iets wat je jezelf toe-eigent: het wordt je gegeven.\n\nHet gebruik leeft nog steeds. In katholieke kerken hoort handoplegging bij de wijding van een diaken, priester of bisschop. In protestantse kerken hoort ze bij de bevestiging van een predikant, en in veel gemeenten ook van ouderlingen en diakens. In evangelische gemeenten legt men elkaar vaak de handen op bij het gebed voor iemand die ziek is."
        },
        {
            vraag: "Hoeveel mensen gingen op de Pinksterdag in Jezus geloven en lieten zich dopen?",
            antwoorden: ["Ongeveer tien", "Ongeveer drieduizend", "Ongeveer honderd", "Bijna niemand"],
            correct: "Ongeveer drieduizend",
            bijbelplaats: "Handelingen 2:41"
        },
        {
            vraag: "In Damascus was Saulus drie dagen lang blind. Toen stuurde God iemand naar hem toe, en Saulus kon weer zien. Wie was dat?",
            antwoorden: ["Petrus", "Ananias", "Barnabas", "Stefanus"],
            correct: "Ananias",
            bijbelplaats: "Handelingen 9:17-18"
        },
        {
            vraag: "Petrus klopte 's nachts aan bij een huis waar de gemeente bijeen was. Een meisje, Rhode, herkende zijn stem. Wat deed ze van blijdschap?",
            antwoorden: ["Ze deed meteen open", "Ze vergat de deur open te doen en rende naar binnen om het te vertellen", "Ze dacht dat het zijn geest was en durfde de deur niet voor hem open te doen", "Ze geloofde niet dat het Petrus was en deed de deur op slot"],
            correct: "Ze vergat de deur open te doen en rende naar binnen om het te vertellen",
            bijbelplaats: "Handelingen 12:13-14"
        },
        {
            vraag: "In Troas raakte een jongen, Eutychus, tijdens een lange toespraak in slaap en viel uit een hoog raam. Wat deed Paulus?",
            antwoorden: ["Hij praatte gewoon door en deed alsof er niks aan de hand was", "Hij ging naar beneden, sloeg zijn armen om hem heen en zei dat hij leefde", "Hij schrok en vluchtte weg", "Hij riep een dokter"],
            correct: "Hij ging naar beneden, sloeg zijn armen om hem heen en zei dat hij leefde",
            bijbelplaats: "Handelingen 20:9-12",
            uitleg: "Eutychus was dood toen ze hem opraapten (Handelingen 20:9). Wat Paulus deed, lijkt op wat de profeet Elia deed bij een gestorven jongen: hij strekte zich over het kind uit en bad, en God gaf het kind het leven terug (1 Koningen 17:21-22). Lucas vertelt niet of Paulus daarbij ook bad, al zou dat goed passen bij wat Elia deed. Maar het was God die de jongen weer levend maakte."
        },
        {
            vraag: "Toen Paulus gevangenzat, hoorde zijn jonge neef van een plan om Paulus kwaad te doen. Wat deed hij?",
            antwoorden: ["Hij zei niets, want hij was bang voor de mannen met het plan", "Hij liep weg en ging terug naar zijn familie in Tarsus", "Hij waarschuwde Paulus, en daarna de Romeinse bevelhebber", "Hij koos de kant van de mannen met het slechte plan"],
            correct: "Hij waarschuwde Paulus, en daarna de Romeinse bevelhebber",
            bijbelplaats: "Handelingen 23:16-22"
        }
    ],
    expert: [
        {
            vraag: "Na het verraad van Judas moesten de elf apostelen iemand kiezen die zijn plaats zou innemen. Er bleven twee kandidaten over, en het werd Mattias. Maar hóe maakten zij die keuze?",
            antwoorden: ["Ze baden, en lieten daarna het lot beslissen", "Ze lieten de hele gemeente stemmen", "Petrus wees hem persoonlijk aan", "Ze kozen degene die het langst bij Jezus was geweest"],
            correct: "Ze baden, en lieten daarna het lot beslissen",
            bijbelplaats: "Handelingen 1:23-26"
        },
        {
            vraag: "In de stad Joppe was een vrouw gestorven die veel goeds had gedaan voor arme mensen. Petrus bad, en God maakte haar weer levend. Hoe heette zij?",
            antwoorden: ["Maria", "Lydia", "Tabita", "Marta"],
            correct: "Tabita",
            bijbelplaats: "Handelingen 9:36-41",
            uitleg: "Ze had twee namen: Tabita in het Aramees en Dorkas in het Grieks. Allebei betekenen ze gazelle. Joppe was een havenstad waar beide talen klonken, en veel mensen hadden daar een naam in elke taal. Paulus deed iets vergelijkbaars: onder Joden heette hij Saulus, en in de Romeinse wereld gebruikte hij zijn Latijnse naam Paulus."
        },
        {
            vraag: "In welke stad werden de volgelingen van Jezus voor het eerst \"christenen\" genoemd?",
            antwoorden: ["Jeruzalem", "Rome", "Antiochië", "Athene"],
            correct: "Antiochië",
            bijbelplaats: "Handelingen 11:26"
        },
        {
            vraag: "Wie reisde in het begin samen met Paulus om mensen over Jezus te vertellen?",
            antwoorden: ["Andreas", "Matteüs", "Tomas", "Barnabas"],
            correct: "Barnabas",
            bijbelplaats: "Handelingen 13:2-3"
        },
        {
            vraag: "Lydia is de eerste in Filippi van wie Lucas vertelt dat ze in Jezus ging geloven. Wat was haar werk?",
            antwoorden: ["Ze had een kapsalon aan het marktplein", "Ze verkocht kostbare purperen stof", "Ze gaf les aan een school voor meisjes", "Ze was koningin van de stad Filippi"],
            correct: "Ze verkocht kostbare purperen stof",
            bijbelplaats: "Handelingen 16:14"
        },
        {
            vraag: "Paulus en Silas zaten gevangen in Filippi. Wat deden ze midden in de nacht?",
            antwoorden: ["Ze sliepen diep, want ze waren doodmoe van de reis", "Ze baden en zongen liederen voor God", "Ze waren boos en schreeuwden zo hard dat de hele gevangenis hen kon horen", "Ze bedachten een plan om te vluchten"],
            correct: "Ze baden en zongen liederen voor God",
            bijbelplaats: "Handelingen 16:25"
        },
        {
            vraag: "Paulus en Silas zongen 's nachts in de gevangenis van Filippi. Wat gebeurde er toen?",
            antwoorden: ["Andere gevangenen begonnen mee te zingen", "De wachters vielen in slaap", "Er kwam een aardbeving en de deuren sprongen open", "Andere gevangenen werden boos en vroegen of ze wilden stoppen met zingen"],
            correct: "Er kwam een aardbeving en de deuren sprongen open",
            bijbelplaats: "Handelingen 16:26"
        },
        {
            vraag: "In de stad Lystra riep Paulus tegen een man die nog nooit had kunnen lopen dat hij moest opstaan. De man sprong op en liep. Wat dachten de mensen toen?",
            antwoorden: ["Dat het toeval was", "Dat Paulus en Barnabas goden waren", "Dat Paulus een goede dokter was", "Dat het niet echt was en dat het kwakzalvers waren"],
            correct: "Dat Paulus en Barnabas goden waren",
            bijbelplaats: "Handelingen 14:11",
            uitleg: "De mensen in Lystra spraken hun eigen streektaal en riepen dat de goden als mensen naar hen toe waren gekomen: Barnabas noemden zij Zeus en Paulus Hermes, omdat hij het woord voerde. De priester van Zeus kwam zelfs met stieren en bloemenkransen aanzetten om offers te brengen. Paulus en Barnabas schrokken daar zo van dat ze hun kleren scheurden en riepen dat zij gewone mensen waren, net als de anderen.\n\nEen kwakzalver is iemand die doet alsof hij zieke mensen kan genezen, terwijl hij dat helemaal niet kan. In sommige Bijbelvertalingen noemt Job zijn vrienden kwakzalvers (Job 13:4), omdat ze wel raad geven maar hem niet echt helpen."
        },
        {
            vraag: "De christenen in Jeruzalem waren eerst bang voor Saulus. Wie nam het voor hem op en bracht hem bij de apostelen?",
            antwoorden: ["Petrus", "Barnabas", "Stefanus", "Lucas"],
            correct: "Barnabas",
            bijbelplaats: "Handelingen 9:26-27"
        },
        {
            vraag: "De profeet Agabus kwam naar de gemeente in Antiochië en voorspelde dat er iets ergs zou komen over het hele Romeinse Rijk. Wat voorspelde hij?",
            antwoorden: ["Een grote storm", "Een grote hongersnood", "Een oorlog", "Een grote plaag"],
            correct: "Een grote hongersnood",
            bijbelplaats: "Handelingen 11:27-28; 21:10-11",
            uitleg: "Agabus hoorde bij een groepje profeten dat vanuit Jeruzalem naar Antiochië kwam. Hij komt twee keer voor in Handelingen, en allebei de keren voorspelt hij iets. Hier voorspelt hij de hongersnood, die er inderdaad kwam toen Claudius keizer was.\n\nDe tweede keer ontmoet hij Paulus in Caesarea: hij pakt Paulus' riem, bindt er zijn eigen handen en voeten mee vast en zegt dat het de eigenaar van die riem in Jeruzalem zo zal vergaan. Profeten deden dat vaker — een gebaar dat je niet vergeet, in plaats van alleen woorden."
        },
        {
            vraag: "Op de Pinksterdag dachten spotters dat de leerlingen dronken waren. Petrus zei dat dat niet kon: \"Het is pas het derde uur van de dag.\" Hoe laat was dat ongeveer?",
            antwoorden: [
                "Ongeveer negen uur 's ochtends",
                "Rond het middaguur",
                "Drie uur 's middags",
                "Vlak voor zonsondergang"
            ],
            correct: "Ongeveer negen uur 's ochtends",
            bijbelplaats: "Handelingen 2:15",
            uitleg: "De Joden telden de uren vanaf zonsopgang, dus het \"derde uur\" is ongeveer negen uur 's ochtends — veel te vroeg om dronken te zijn. Daarom was het een goed weerwoord. Hoe de uren van de dag verder werkten, staat in Bijbeltraining onder \"Ontdekken\", bij \"Hoe leefden ze toen\" onder \"Tijd\"."
        },
        {
            vraag: "Paulus zegt dat hij \"aan de voeten van Gamaliël\" is opgeleid. Wat betekent die uitdrukking?",
            antwoorden: ["Hij was leerling van die leraar en zat bij de lessen op de grond", "Hij heeft die leraar verzorgd toen die oud werd", "Hij is als kind door hem gedoopt", "Hij heeft zijn schoenen mogen dragen als eerbetoon"],
            correct: "Hij was leerling van die leraar en zat bij de lessen op de grond",
            bijbelplaats: "Handelingen 22:3 · Lucas 10:39",
            uitleg: "Een leraar zat op een stoel of verhoging, en zijn leerlingen zaten op de grond om hem heen. \"Aan iemands voeten zitten\" werd daardoor de gewone uitdrukking voor \"bij iemand in de leer zijn\". Datzelfde beeld staat bij Maria, de zus van Marta: zij zat aan Jezus' voeten en luisterde. Dat was voor een vrouw ongebruikelijk — zij nam de plaats in van een leerling."
        },
        {
            vraag: "De apostelen moesten voor \"de Hoge Raad\" verschijnen. Wat was dat voor een raad?",
            antwoorden: ["De hoogste Joodse rechtbank", "De raad van de Romeinse gouverneur", "Een vergadering van alle inwoners van Jeruzalem", "De vergadering van de oudsten van één synagoge"],
            correct: "De hoogste Joodse rechtbank",
            bijbelplaats: "Handelingen 5:27",
            uitleg: "Deze raad heette het Sanhedrin. Volgens de Joodse overlevering telde hij eenenzeventig leden — priesters, oudsten en schriftgeleerden — onder leiding van de hogepriester. Het was de hoogste Joodse raad en rechtbank, maar onder Romeins bestuur had hij niet het laatste woord: een doodvonnis kon hij niet zonder de Romeinen uitvoeren (Johannes 18:31). Daarom werd Jezus na het verhoor doorgestuurd naar Pilatus."
        },
        {
            vraag: "Paulus zegt: \"Ik beroep mij op de keizer.\" Waarom kon hij dat doen?",
            antwoorden: ["Hij was Romeins burger, en die had het recht zijn zaak in Rome te laten behandelen", "Hij was priester geweest en had daardoor bijzondere rechten", "Hij had de gouverneur betaald voor die gunst", "Iedere gevangene mocht dat vragen, maar het werd bijna nooit werkelijk toegestaan"],
            correct: "Hij was Romeins burger, en die had het recht zijn zaak in Rome te laten behandelen",
            bijbelplaats: "Handelingen 25:11; 26:32",
            uitleg: "Het Romeinse burgerrecht gaf een handvol rechten die voor gewone inwoners niet golden: je mocht niet zonder vonnis gegeseld worden, niet gekruisigd worden, en je mocht je zaak naar Rome laten verwijzen. Zodra Paulus die woorden uitsprak, was de zaak uit handen van de gouverneur — die kón hem daarna niet meer vrijlaten, ook al vond hij hem onschuldig. Het beroep bracht Paulus dus naar Rome, maar het sloot tegelijk de deur naar vrijlating."
        },
        {
            vraag: "Paulus vraagt of het is toegestaan een Romeins burger te geselen zonder vonnis. Waarom schrokken de soldaten daarvan?",
            antwoorden: ["Dat was verboden, en wie het toch deed kon zelf gestraft worden", "Zij hadden geen bevel van de gouverneur gekregen", "Geselen mocht alleen op de sabbat niet", "Zij dachten dat hij een priester was"],
            correct: "Dat was verboden, en wie het toch deed kon zelf gestraft worden",
            bijbelplaats: "Handelingen 22:25",
            uitleg: "Twee oude Romeinse wetten verboden het om een burger zonder vonnis te binden of te slaan. Wie dat toch deed, riskeerde zelf een zware straf, en de commandant in dit verhaal schrikt dan ook oprecht — hij had Paulus al laten vastbinden.\n\nHet burgerrecht was niet aan een gebied gebonden: je nam het mee waar je ook kwam, en één zin was genoeg om het in te roepen. Daarom valt het op dat Paulus die zin niet altijd uitsprak: in Filippi werd hij eerst met stokken geslagen, en pas de volgende dag zei hij dat hij Romeins burger was (Handelingen 16:37)."
        },
        {
            vraag: "Paulus werd overgezet op een schip uit Alexandrië, op weg naar Italië. Wat vervoerde zo'n schip vooral?",
            antwoorden: ["Graan uit Egypte, waarmee de stad Rome werd gevoed", "Marmer voor de bouw van tempels", "Soldaten die met verlof gingen", "Wilde dieren voor de spelen in het theater"],
            correct: "Graan uit Egypte, waarmee de stad Rome werd gevoed",
            bijbelplaats: "Handelingen 27:6, 38",
            uitleg: "Egypte was de graanschuur van het rijk. Elk jaar voeren grote vrachtschepen graan naar Rome, want de stad had naar schatting zo'n miljoen inwoners en kon zichzelf niet voeden. Die schepen waren de grootste van hun tijd — er konden honderden mensen mee. Daarom konden er 276 mensen aan boord zijn toen het schip verging. Om het schip lichter te maken, gooiden ze het graan ten slotte overboord."
        },
        {
            vraag: "Op het Wekenfeest waren er in Jeruzalem \"Joden en proselieten\". Wat is een proseliet?",
            antwoorden: ["Iemand die niet als Jood geboren was, maar wel helemaal Jood was geworden", "Iemand die alleen op feestdagen naar de tempel ging", "Een Jood die in het buitenland woonde", "Een leerling van een schriftgeleerde"],
            correct: "Iemand die niet als Jood geboren was, maar wel helemaal Jood was geworden",
            bijbelplaats: "Handelingen 2:10-11",
            uitleg: "Er waren twee soorten buitenstaanders die zich tot de God van Israël wendden. Een godvrezende kwam naar de synagoge en vereerde de God van Israël, maar bleef formeel buiten het volk. Een proseliet ging helemaal over: hij liet zich besnijden en gold daarna volledig als Jood.\n\nLucas noemt beide groepen apart — Cornelius was een godvrezende, en onder de pelgrims op het Wekenfeest waren proselieten. Dat onderscheid verklaart waarom de vraag of niet-Joden zich moesten laten besnijden later zo'n groot conflict werd."
        },
        {
            vraag: "In de eerste gemeente werden zeven mannen gekozen voor een bepaalde taak. Waarom was dat nodig?",
            antwoorden: ["Griekssprekende weduwen werden overgeslagen bij de dagelijkse voedselverdeling", "Er waren te weinig mensen om de tempel schoon te houden", "De apostelen wilden elk jaar een tijd met vakantie en hadden vervangers nodig", "Er moest iemand de brieven van Paulus rondbrengen"],
            correct: "Griekssprekende weduwen werden overgeslagen bij de dagelijkse voedselverdeling",
            bijbelplaats: "Handelingen 6:1-3",
            uitleg: "In de eerste gemeente zaten twee groepen Joden door elkaar: mensen die Aramees spraken, en mensen die Grieks spraken en vaak uit andere delen van het rijk kwamen. Die tweede groep vond dat hun weduwen bij het dagelijks uitdelen van eten werden overgeslagen. Opvallend: alle zeven gekozen mannen hebben een Griekse naam. Dat bewijst niet dat ze allemaal uit die groep kwamen — ook in Judea droegen Joden Griekse namen — maar het kan het vertrouwen van de Griekssprekende gelovigen hebben geholpen."
        },
        {
            vraag: "De Heilige Geest kwam op de dag dat de Joden het Wekenfeest vierden. Waar komt die naam vandaan?",
            antwoorden: ["Het viel zeven weken na Pesach, aan het eind van de graanoogst", "Het duurde zeven weken achter elkaar", "Men vastte er zeven weken op vooruit", "Het werd elke zeven weken opnieuw gevierd, het hele jaar door"],
            correct: "Het viel zeven weken na Pesach, aan het eind van de graanoogst",
            bijbelplaats: "Handelingen 2:1 · Leviticus 23:15-16",
            uitleg: "Het Wekenfeest viel vijftig dagen na Pesach, aan het eind van de graanoogst: men bracht de eerste broden van de nieuwe tarwe naar de tempel. Griekssprekende Joden noemden die dag pentēkostē, \"de vijftigste\", en daar komt ons woord Pinksteren vandaan.\n\nHet christelijke Pinksteren is dus niet hetzelfde feest, maar het eerste Pinksteren viel wel op die dag — net zoals het lijden en opstaan van Jezus samenvielen met Pesach. Dat is geen toeval: wat christenen vieren, gebeurde op die Joodse feestdagen. En omdat Jeruzalem op zo'n feest vol pelgrims uit alle windstreken was, waren er die dag ook zoveel talen te horen."
        },
        {
            vraag: "Paulus verdiende zijn brood als tentenmaker. Van welke stof uit zijn geboortestreek Cilicië werden tenten vaak gemaakt?",
            antwoorden: ["Van geweven geitenhaar, een stevige stof die water tegenhield", "Van dunne planken die met touw aan elkaar zaten", "Van gedroogde rietmatten uit de moerassen", "Van geverfd linnen dat uit Egypte kwam"],
            correct: "Van geweven geitenhaar, een stevige stof die water tegenhield",
            bijbelplaats: "Handelingen 18:3",
            uitleg: "De stof waarvan die tenten werden gemaakt, heette cilicium: geweven geitenhaar, ruw en stug, maar zo dicht dat het de regen goed tegenhield. De naam komt van Cilicië, de streek waar die stof vandaan kwam — en dat is precies de streek waar Paulus geboren was, want Tarsus lag daar.\n\nOf hij zelf met die stof werkte of eerder met leer, weten we niet zeker: het woord dat Lucas gebruikt kan allebei betekenen. Met dat werk verdiende hij onderweg zijn eigen brood, zodat hij niemand om geld hoefde te vragen."
        },
        {
            vraag: "Paulus werd meegenomen naar de Areopagus in Athene. Wat was dat voor plek?",
            antwoorden: ["Een rotsheuvel waar de raad van de stad bijeenkwam", "De grootste tempel van de stad", "De markt waar de kooplieden stonden", "Het theater waar toneelstukken werden opgevoerd"],
            correct: "Een rotsheuvel waar de raad van de stad bijeenkwam",
            bijbelplaats: "Handelingen 17:19",
            uitleg: "De naam betekent \"heuvel van Ares\", de Griekse oorlogsgod, die de Romeinen Mars noemden. De raad die oorspronkelijk op die heuvel vergaderde, droeg dezelfde naam: de Areopagus. Of Paulus op de heuvel zelf sprak of voor die raad werd gebracht, vertelt Lucas niet precies. Wel moest hij daar uitleggen wat hij leerde, omdat de Atheners zijn boodschap nieuw en vreemd vonden (Handelingen 17:19-20)."
        },
        {
            vraag: "Vier mannen in Jeruzalem hadden een gelofte gedaan. Paulus ging met hen mee naar de tempel en betaalde hun kosten. Wat hoorde er bij het einde van zo'n gelofte?",
            antwoorden: ["Je hoofd kaalscheren en offers brengen in de tempel", "Een jaar lang de stad niet verlaten, ook niet voor het feest", "Je haar laten groeien tot het op de grond kwam", "Zeven dagen vasten in de woestijn"],
            correct: "Je hoofd kaalscheren en offers brengen in de tempel",
            bijbelplaats: "Handelingen 21:23-26 · Numeri 6:18",
            uitleg: "Zo'n gelofte staat beschreven in Numeri 6. Wie hem aflegde, zette zich een tijd lang apart voor God: geen wijn, geen druiven, en geen schaar of scheermes over je haar. Aan het einde schoor je je hoofd kaal en verbrandde je het haar bij het offer. Het lange haar was dus zichtbaar bewijs dat je midden in zo'n periode zat."
        },
        {
            vraag: "Cornelius wordt \"godvrezend\" genoemd. Wat waren godvrezenden?",
            antwoorden: ["Niet-Joden die de God van Israël vereerden zonder helemaal Jood te worden", "Joden die strenger leefden dan de anderen", "Mensen die bang waren voor Gods straf en daarom liever bij de tempel wegbleven", "Priesters die alleen in de tempel mochten dienen"],
            correct: "Niet-Joden die de God van Israël vereerden zonder helemaal Jood te worden",
            bijbelplaats: "Handelingen 10:2",
            uitleg: "Rond de synagogen in de Romeinse wereld hing een groep niet-Joden die de God van Israël vereerden: ze kwamen luisteren, probeerden naar Gods geboden te leven en gaven geld, maar lieten zich niet besnijden en bleven dus formeel buiten het volk. Lucas noemt hen godvrezenden. Wie wél helemaal overging, heette een proseliet.\n\nCornelius hoorde bij de eerste groep, en juist daarom is zijn verhaal zo belangrijk: bij hem zegt Petrus hardop dat God geen onderscheid maakt tussen mensen, en ontvangen niet-Joden de Heilige Geest zonder eerst Jood te worden (Handelingen 10:34-35, 44-47)."
        },
        {
            vraag: "Lucas schrijft dat de Olijfberg \"een sabbatsreis\" van Jeruzalem lag. Wat is dat voor afstand?",
            antwoorden: ["Ongeveer een kilometer: zo ver mocht je op sabbat lopen", "Precies één dagreis te voet", "De afstand die een ezel op één dag aflegt", "De afstand van de tempel tot de stadsmuur"],
            correct: "Ongeveer een kilometer: zo ver mocht je op sabbat lopen",
            bijbelplaats: "Handelingen 1:12",
            uitleg: "Op sabbat mocht je je stad of dorp eigenlijk niet uit (Exodus 16:29). Binnen je eigen woonplaats mocht je overal komen, ook naar de synagoge. Maar buiten de grens van je stad of dorp mocht je hooguit tweeduizend el lopen: ongeveer negenhonderd meter. Lucas gebruikt die maat om te laten zien hoe dicht de Olijfberg bij Jeruzalem lag."
        },
        {
            vraag: "In het visioen van Petrus worden dieren \"rein\" of \"onrein\" genoemd. Wat betekende dat?",
            antwoorden: ["Of je het volgens de wet van Mozes wel of niet mocht eten", "Of het dier wild was of door mensen gehouden werd", "Of het dier gezond of ziek was", "Of het dier jong of oud was"],
            correct: "Of je het volgens de wet van Mozes wel of niet mocht eten",
            bijbelplaats: "Handelingen 10:14",
            uitleg: "In Leviticus 11 staat welke dieren wel en niet gegeten mochten worden. Het ging daarbij niet om vies of schoon, en ook niet om gezond of ongezond — het was een regel die het volk Israël anders maakte dan de volken eromheen. Rein en onrein gold trouwens niet alleen voor eten. Wie een dode had aangeraakt, een bepaalde huidziekte had gehad of net een kind had gekregen, was ook een tijd onrein en moest wachten voordat hij weer naar de tempel mocht."
        },
        {
            vraag: "De zeelieden zochten een haven om te \"overwinteren\". Waarom voer men 's winters niet?",
            antwoorden: ["Stormen en slecht zicht maakten de zee te gevaarlijk; men wachtte tot het voorjaar", "Het water bevroor in die tijd", "De schepen moesten elk jaar gerepareerd worden, want hout ging in het water rotten", "Er waaide in de winter te weinig wind om te varen"],
            correct: "Stormen en slecht zicht maakten de zee te gevaarlijk; men wachtte tot het voorjaar",
            bijbelplaats: "Handelingen 27:12",
            uitleg: "Overwinteren betekende voor zeelieden: het schip in een beschutte haven leggen en daar de hele winter blijven liggen, bemanning en passagiers erbij. Van ongeveer november tot maart vermeed men lange zeereizen zoveel mogelijk. Schepen voeren op zicht — overdag op de kust, 's nachts op de sterren — en met winterse bewolking zag je vaak geen van beide. Bovendien waren de stormen zwaar.\n\nPaulus was als gevangene op weg naar Rome, en die reis liep precies tegen die periode aan. Paulus raadde aan om te blijven, maar men wilde nog naar een betere winterhaven varen. Onderweg raakte het schip in een zware storm en verging het."
        },
        {
            vraag: "Petrus logeerde in Joppe bij Simon de leerlooier. Wat deed een leerlooier?",
            antwoorden: ["Hij maakte huiden van geslachte dieren tot leer", "Hij verkocht wol op de markt", "Hij maakte schoenen voor de soldaten", "Hij verzorgde de dieren die geofferd werden"],
            correct: "Hij maakte huiden van geslachte dieren tot leer",
            bijbelplaats: "Handelingen 9:43",
            uitleg: "Leerlooien was zwaar werk en het stonk enorm — men gebruikte onder meer kalk en urine om het haar van de huid te krijgen. Daarom lag een leerlooierij meestal aan de rand van de bebouwing, en het huis van Simon stond aan zee (Handelingen 10:6). Een leerlooier kreeg ook huiden van dieren die vanzelf gestorven waren, en wie zo'n dood dier aanraakte, was volgens de wet onrein. Veel uitleggers vinden het daarom geen toeval dat Lucas dit noemt: vlak daarna krijgt Petrus het visioen over rein en onrein."
        },
        {
            vraag: "Tijdens de storm lieten de zeelieden een peillood zakken. Waarvoor diende dat?",
            antwoorden: ["Om te meten hoe diep het water was en te weten of land dichtbij kwam", "Om het schip vast te leggen aan de bodem", "Om te wegen hoeveel lading er aan boord was", "Om de richting van de stroming te bepalen en zo sneller te kunnen varen"],
            correct: "Om te meten hoe diep het water was en te weten of land dichtbij kwam",
            bijbelplaats: "Handelingen 27:28"
        },
        {
            vraag: "Cornelius kreeg bezoek van een engel. Die zei dat hij mannen naar de stad Joppe moest sturen om iemand te laten halen. Wie moest Cornelius laten komen?",
            antwoorden: ["Paulus", "Petrus", "Filippus", "Lucas"],
            correct: "Petrus",
            bijbelplaats: "Handelingen 10:3-5"
        },
        {
            vraag: "Voordat christenen \"christenen\" heetten, sprak men over mensen die bij \"de Weg\" hoorden. Wat werd daarmee bedoeld?",
            antwoorden: ["Een vroege naam voor het geloof van de volgelingen van Jezus", "De pelgrimsroute naar Jeruzalem", "De hoofdstraat waar de gelovigen samenkwamen", "De reis die Paulus naar Damascus maakte"],
            correct: "Een vroege naam voor het geloof van de volgelingen van Jezus",
            bijbelplaats: "Handelingen 9:2; 19:9, 23; 24:14, 22",
            uitleg: "Lucas gebruikt die naam een paar keer, onder meer als hij vertelt hoe Saulus de volgelingen van Jezus vervolgde. Waar de naam vandaan komt, vertelt hij niet. Hij past wel bij wat Jezus over Zichzelf zei: \"Ik ben de weg, de waarheid en het leven\" (Johannes 14:6)."
        },
        {
            vraag: "Barnabas verkocht een stuk land en bracht het geld naar de apostelen. Wat betekent de bijnaam Barnabas, die de apostelen hem gaven?",
            antwoorden: ["Zoon van de vertroosting", "Zoon van de donder", "Zoon van het licht", "Zoon van de vrede"],
            correct: "Zoon van de vertroosting",
            bijbelplaats: "Handelingen 4:36",
            uitleg: "Barnabas heette eigenlijk Jozef. Lucas legt zijn bijnaam in het Grieks uit als \"zoon van de vertroosting\". \"Zoon van\" betekent hier: iemand die zo is. Het Griekse woord dat Lucas gebruikt, paraklèsis (<span class='grieks'>παράκλησις</span>), betekent zowel troost als bemoediging. Allebei passen ze bij hem: toen de christenen in Jeruzalem bang waren voor Saulus, nam Barnabas het voor hem op, en in Antiochië bemoedigde hij iedereen om trouw te blijven aan de Heer."
        }
    ]
};

// =====================================================================
// 1 & 2 Korintiërs — vragenpool (50 vragen: beginner 16, advanced 16,
// expert 18)
// De sleutel "1 & 2 Korintiërs" is exact de `naam` uit boekenplanken.paulus,
// zodat openBoek(boek.naam) de juiste pool vindt. vragenData bestaat hier al.
// =====================================================================
vragenData["1 & 2 Korintiërs"] = {
    beginner: [
        {
            vraag: "Wie schreef de brieven 1 en 2 Korintiërs?",
            antwoorden: ["Petrus", "Paulus", "Johannes", "Lucas"],
            correct: "Paulus",
            bijbelplaats: "1 Korintiërs 1:1 · 2 Korintiërs 1:1"
        },
        {
            vraag: "Aan welke stad schreef Paulus deze brieven?",
            antwoorden: ["Rome", "Efeze", "Korinte", "Athene"],
            correct: "Korinte",
            bijbelplaats: "1 Korintiërs 1:2 · 2 Korintiërs 1:1",
            kist: false
        },
        {
            vraag: "Hoeveel brieven aan de Korintiërs staan er in de Bijbel?",
            antwoorden: ["Eén", "Twee", "Drie", "Vijf"],
            correct: "Twee",
            bijbelplaats: "1 Korintiërs 1:1 · 2 Korintiërs 1:1"
        },
        {
            vraag: "In het dertiende hoofdstuk van 1 Korintiërs staat een beroemd stuk over de liefde. Hoe beschrijft Paulus de liefde daar?",
            antwoorden: ["Geduldig en vriendelijk", "Sterk en dapper", "Streng maar rechtvaardig", "Vrolijk en grappig"],
            correct: "Geduldig en vriendelijk",
            bijbelplaats: "1 Korintiërs 13:4-5"
        },
        {
            vraag: "Paulus schrijft dat de gelovigen samen één lichaam vormen, met veel verschillende delen. Wat wil hij daarmee zeggen?",
            antwoorden: ["Elk deel is nodig, ook het deel dat klein of zwak lijkt", "Alle delen moeten precies hetzelfde doen", "De belangrijkste delen zitten vanbinnen", "Een groot lichaam werkt beter dan een klein"],
            correct: "Elk deel is nodig, ook het deel dat klein of zwak lijkt",
            bijbelplaats: "1 Korintiërs 12:12, 22"
        },
        {
            vraag: "Paulus vergelijkt de gemeente in Korinte met een akker. Hij plantte en iemand anders gaf water. Maar wie liet alles écht groeien?",
            antwoorden: ["Paulus zelf", "Apollos", "God", "Niemand"],
            correct: "God",
            bijbelplaats: "1 Korintiërs 3:6, 9"
        },
        {
            vraag: "Paulus schrijft de christenen in Korinte dat ze alles op één manier moeten doen. Op welke manier is dat?",
            antwoorden: ["Met liefde", "Zo snel mogelijk", "Helemaal in hun eentje", "Alleen als ze er zin in hebben"],
            correct: "Met liefde",
            bijbelplaats: "1 Korintiërs 16:14"
        },
        {
            vraag: "Paulus zegt dat wie bij Christus hoort, helemaal nieuw wordt. Hoe noemt hij dat?",
            antwoorden: ["Een nieuwe schepping", "Een beter mens", "Een nieuwe kans", "Een groot wonder"],
            correct: "Een nieuwe schepping",
            bijbelplaats: "2 Korintiërs 5:17"
        },
        {
            vraag: "Paulus schrijft over het geven van geld om anderen te helpen. Hoe kun je dat het beste doen?",
            antwoorden: ["Met tegenzin", "Pas als een ander eerst iets geeft", "Blij en van harte", "Alleen als anderen het zien"],
            correct: "Blij en van harte",
            bijbelplaats: "2 Korintiërs 9:7"
        },
        {
            vraag: "Paulus schrijft in 2 Korintiërs wat hij allemaal meemaakte toen hij het goede nieuws over Jezus bracht. Hoe was zijn leven in die jaren?",
            antwoorden: ["Hij leed schipbreuk en was vaak in gevaar", "Hij had altijd vakantie en geen werk", "Hij bleef veilig thuis bij zijn familie in Tarsus", "Hij mocht rustig in een mooi groot paleis wonen"],
            correct: "Hij leed schipbreuk en was vaak in gevaar",
            bijbelplaats: "2 Korintiërs 11:25-26"
        },
        {
            vraag: "Paulus zegt dat je álles voor iemand kunt doen, zelfs eten en drinken. Voor wie kun je het doen?",
            antwoorden: ["Alleen voor jezelf", "Voor de keizer", "Voor God, om Hem eer te geven", "Voor de mensen die je aardig vinden"],
            correct: "Voor God, om Hem eer te geven",
            bijbelplaats: "1 Korintiërs 10:31"
        },
        {
            vraag: "Er zijn veel verschillende gaven in de gemeente. Wat zegt Paulus daarover?",
            antwoorden: ["Ze komen allemaal van dezelfde Geest", "Alleen Paulus heeft ze", "Ze zijn niet belangrijk", "Je krijgt ze pas als je heel oud bent geworden"],
            correct: "Ze komen allemaal van dezelfde Geest",
            bijbelplaats: "1 Korintiërs 12:4, 7-10",
            uitleg: "Een gave is iets goeds dat je van God krijgt om er anderen mee te helpen. Paulus noemt er een heel aantal, zoals wijsheid, geloof en de gave om zieken te genezen."
        },
        {
            vraag: "De gemeenten in Macedonië waren zelf arm, maar deden toch iets bijzonders. Wat deden zij?",
            antwoorden: ["Ze hielden alles voor zichzelf", "Ze gaven royaal om anderen te helpen", "Ze vroegen zelf om hulp", "Ze lieten een groot standbeeld van Paulus maken"],
            correct: "Ze gaven royaal om anderen te helpen",
            bijbelplaats: "2 Korintiërs 8:1-3"
        },
        {
            vraag: "Paulus noemt zichzelf en zijn medewerkers \"gezanten\" (boodschappers) van Christus. Wat is hun taak?",
            antwoorden: ["De mensen dwingen om voortaan in Jezus te geloven", "Op de markt luid roepen dat de wereld vergaat", "Namens Christus mensen oproepen om vrede met God te sluiten", "Vooral veel reizen en belangrijke mensen bezoeken"],
            correct: "Namens Christus mensen oproepen om vrede met God te sluiten",
            bijbelplaats: "2 Korintiërs 5:20"
        },
        {
            vraag: "Paulus geeft de gelovigen een opdracht over hun eigen geloof. Wat moeten ze doen?",
            antwoorden: ["Zoveel mogelijk goede daden aan iedereen laten zien", "Eerlijk bij zichzelf nagaan of ze echt geloven", "Nergens over nadenken en gewoon doorgaan", "Elke week een ander geloof uitproberen"],
            correct: "Eerlijk bij zichzelf nagaan of ze echt geloven",
            bijbelplaats: "2 Korintiërs 13:5"
        },
        {
            vraag: "Paulus noemt zichzelf en Apollos \"medewerkers\". Met wie werken ze samen?",
            antwoorden: ["Met de filosofen van Athene", "Met God", "Met de koning", "Met niemand"],
            correct: "Met God",
            bijbelplaats: "1 Korintiërs 3:9"
        }
    ],
    advanced: [
        {
            vraag: "Paulus vergelijkt het geloof met een wedstrijd. Wat moet je doen om de prijs te winnen?",
            antwoorden: ["Stoppen halverwege", "Wachten op anderen, zodat je samen over de finish komt", "Doorzetten, net als een hardloper die doorrent", "Alleen meedoen als je zeker weet dat je zult winnen"],
            correct: "Doorzetten, net als een hardloper die doorrent",
            bijbelplaats: "1 Korintiërs 9:24-27"
        },
        {
            vraag: "Aan het slot van zijn eerste brief aan de Korintiërs geeft Paulus een paar korte bevelen achter elkaar, als een aanmoediging voor onderweg. Wat draagt hij hun onder andere op?",
            antwoorden: ["Sta vast in het geloof en wees moedig", "Pas je aan iedereen aan om vooral geen ruzie te krijgen", "Vertrouw op niemand, zelfs niet op elkaar", "Als het moeilijk wordt, geef dan maar snel op"],
            correct: "Sta vast in het geloof en wees moedig",
            bijbelplaats: "1 Korintiërs 16:13"
        },
        {
            vraag: "Paulus vroeg de gelovigen in Korinte om elke week wat geld opzij te leggen. Waarvoor was dat geld bedoeld?",
            antwoorden: ["Om een groot feest te geven voor de hele stad", "Voor zichzelf, om er zelf beter van te worden", "Om arme gelovigen in Jeruzalem te helpen", "Om een groot nieuw schip te kopen voor hun reizen"],
            correct: "Om arme gelovigen in Jeruzalem te helpen",
            bijbelplaats: "1 Korintiërs 16:1-3"
        },
        {
            vraag: "De mensen in Korinte kozen partij: \"ik ben van Paulus\", \"ik ben van Apollos\". Wat vond Paulus daarvan?",
            antwoorden: ["Dat ze allemaal partij voor hem moesten kiezen", "Dat ze juist één moesten zijn, niet verdeeld", "Dat ze een preekwedstrijd moesten organiseren, om te kijken wie de beste was", "Dat de groep met de meeste mensen gelijk had"],
            correct: "Dat ze juist één moesten zijn, niet verdeeld",
            bijbelplaats: "1 Korintiërs 1:12-13"
        },
        {
            vraag: "Paulus zegt dat je lichaam een heilige plek is, waarin Gods Geest woont. Wat bedoelt hij daarmee?",
            antwoorden: ["Dat je met respect en zorg met je lichaam en je leven omgaat", "Dat je nooit meer iets mag aanraken wat vies is", "Dat je voortaan alleen nog zachtjes en heel rustig mag praten", "Dat je je lichaam nooit meer moe mag maken"],
            correct: "Dat je met respect en zorg met je lichaam en je leven omgaat",
            bijbelplaats: "1 Korintiërs 6:19",
            uitleg: "In Korinte zeiden sommigen: \"Alles is mij toegestaan\" (1 Korintiërs 6:12). Zij dachten dat het er niet toe deed wat je met je lichaam deed. Paulus keert dat om. Het lichaam is geen omhulsel dat je later afgooit, maar de plek waar Gods Geest woont, en daarom ga je er met eerbied mee om. Het hoort dus bij elkaar: hoe je vanbinnen leeft en hoe je met je lichaam omgaat. Datzelfde staat in de geloofsbelijdenis, waar christenen de opstanding van het lichaam belijden — niet alleen de ziel gaat verder."
        },
        {
            vraag: "Stel dat iemand alles kan: profeteren, alles begrijpen, zelfs bergen verzetten, maar geen liefde heeft. Wat is die persoon dan, schrijft Paulus?",
            antwoorden: ["Niets", "Bijna volmaakt", "Toch knap bezig", "Al een heel eind"],
            correct: "Niets",
            bijbelplaats: "1 Korintiërs 13:2"
        },
        {
            vraag: "Bij het avondmaal — bij katholieken de eucharistie — delen de gelovigen brood en wijn, zoals Jezus dat bij het Laatste Avondmaal heeft ingesteld. Waar gaat het daarbij vooral om?",
            antwoorden: ["Om Jezus, die Zijn lichaam en bloed voor ons heeft gegeven", "Om de schepping van de wereld", "Om de tien geboden die Mozes kreeg", "Om God te danken voor de oogst en het dagelijkse eten"],
            correct: "Om Jezus, die Zijn lichaam en bloed voor ons heeft gegeven",
            bijbelplaats: "1 Korintiërs 11:23-26"
        },
        {
            vraag: "Paulus waarschuwt dat kennis je trots kan maken. Wat bouwt mensen dan wél op?",
            antwoorden: ["Liefde", "Een diploma halen", "Macht", "Hard werken"],
            correct: "Liefde",
            bijbelplaats: "1 Korintiërs 8:1"
        },
        {
            vraag: "Paulus zegt dat gelovigen leven door te vertrouwen op God. Wat zet hij daartegenover?",
            antwoorden: ["Wat ze met hun ogen kunnen zien", "Wat de sterren voorspellen", "Hoe sterk ze zijn", "Wat anderen van hen vinden"],
            correct: "Wat ze met hun ogen kunnen zien",
            bijbelplaats: "2 Korintiërs 5:7"
        },
        {
            vraag: "God zei tegen Paulus toen hij het moeilijk had: \"Mijn genade is genoeg.\" Wanneer is Gods kracht op zijn sterkst?",
            antwoorden: ["Juist als wij zwak zijn", "Als wij zelf ook sterk zijn", "Alleen bij belangrijke mensen", "Pas als wij eerst goed ons best doen"],
            correct: "Juist als wij zwak zijn",
            bijbelplaats: "2 Korintiërs 12:9"
        },
        {
            vraag: "Paulus schept niet op over zichzelf, maar ergens anders over. Waarover schept hij wel op?",
            antwoorden: ["Over alle wonderen die hij zelf heeft verricht", "Over zijn eigen kracht", "Over de Heer en over wat God door hem doet", "Over hoe goed hij een toespraak kan houden"],
            correct: "Over de Heer en over wat God door hem doet",
            bijbelplaats: "2 Korintiërs 10:17"
        },
        {
            vraag: "Paulus schrijft dat iedere gelovige een eigen gave van de Geest krijgt. Waarvoor zijn die gaven bedoeld?",
            antwoorden: ["Voor het goede van iedereen samen", "Alleen voor jezelf", "Om mee op te scheppen", "Om anderen jaloers te maken"],
            correct: "Voor het goede van iedereen samen",
            bijbelplaats: "1 Korintiërs 12:7, 11"
        },
        {
            vraag: "Paulus vergelijkt de gemeente met een lichaam. Wat zegt hij over de delen van het lichaam die het zwakst lijken?",
            antwoorden: ["Ze krijgen minder eer dan de andere delen", "Ze mogen gerust worden weggelaten uit het lichaam", "Ze zijn juist heel belangrijk en nodig", "Ze moeten zo sterk mogelijk worden gemaakt"],
            correct: "Ze zijn juist heel belangrijk en nodig",
            bijbelplaats: "1 Korintiërs 12:22"
        },
        {
            vraag: "Paulus zegt dat God iets moois heeft klaargemaakt voor wie Hem liefhebben. Hoe bijzonder is dat?",
            antwoorden: ["Zo bijzonder dat geen mens het uit zichzelf had kunnen bedenken", "Alleen te zien voor mensen die hun hele leven heel erg hun best doen", "Ongeveer zoals de mooiste dag die je ooit hebt gehad", "Alleen voor belangrijke mensen, zoals koningen en priesters"],
            correct: "Zo bijzonder dat geen mens het uit zichzelf had kunnen bedenken",
            bijbelplaats: "1 Korintiërs 2:9-10",
            uitleg: "Paulus zegt er meteen achteraan dat God het door Zijn Geest aan ons bekend heeft gemaakt. Uit onszelf hadden we het nooit kunnen bedenken, maar God laat het ons zien."
        },
        {
            vraag: "Paulus noemt Jezus de \"eersteling\" van wie gestorven zijn. Dat woord komt uit de landbouw. Wat is een eersteling?",
            antwoorden: ["De eerste vrucht van de oogst, het bewijs dat de rest eraan komt", "De grootste vrucht van de hele oogst", "De laatste schoof die van het veld werd gehaald", "Het zaad dat je apart houdt voor volgend jaar"],
            correct: "De eerste vrucht van de oogst, het bewijs dat de rest eraan komt",
            bijbelplaats: "1 Korintiërs 15:20-23 · Leviticus 23:10",
            uitleg: "In Israël brachten de boeren de eerste vruchten van de oogst naar God, als dank. Waren die eerste vruchten rijp, dan wist je dat de rest van de oogst eraan kwam. Zo is het ook met Jezus: Hij is als eerste opgestaan om nooit meer te sterven. Daarom weten christenen dat ook wie bij Hem hoort, eens zal opstaan."
        },
        {
            vraag: "Hoeveel keer leed Paulus schipbreuk, schrijft hij in 2 Korintiërs?",
            antwoorden: ["Nooit", "Eén keer", "Drie keer", "Tien keer"],
            correct: "Drie keer",
            bijbelplaats: "2 Korintiërs 11:25",
            uitleg: "Een schipbreuk is als je schip op zee vergaat, bijvoorbeeld door een zware storm of doordat het op de rotsen loopt. Paulus reisde veel over zee en had dat toen al drie keer meegemaakt. De bekende schipbreuk bij Malta, waar Handelingen 27 over vertelt, kwam daar later nog bij."
        }
    ],
    expert: [
        {
            vraag: "Meteen aan het begin van zijn eerste brief schrijft Paulus dat er iets mis is in Korinte. Waarover maakt hij zich zorgen?",
            antwoorden: ["Ze maakten ruzie en waren verdeeld", "Ze durfden niet meer over Jezus te praten", "Ze wilden geen nieuwe leden meer toelaten", "Ze waren gestopt met samen bidden"],
            correct: "Ze maakten ruzie en waren verdeeld",
            bijbelplaats: "1 Korintiërs 1:10-11"
        },
        {
            vraag: "Paulus zegt dat we nu nog niet alles begrijpen, maar later wel. Waarmee vergelijkt hij dat?",
            antwoorden: ["Met een boek in een taal die je nog niet kent", "Met kijken in een wazige spiegel", "Met een diepe slaap", "Met een lange reis"],
            correct: "Met kijken in een wazige spiegel",
            bijbelplaats: "1 Korintiërs 13:12",
            uitleg: "In de tijd van Paulus waren spiegels meestal van gepoetst metaal. Je zag jezelf daarin maar vaag. Zo kennen we God nu ook nog maar voor een deel. Later zien we Hem helemaal duidelijk, als iemand die recht voor je staat."
        },
        {
            vraag: "Geloof, hoop en liefde blijven, zegt Paulus. Wat zegt hij daarbij?",
            antwoorden: ["Het geloof is de grootste", "De hoop is de grootste", "De liefde is de grootste", "Ze zijn alle drie even groot"],
            correct: "De liefde is de grootste",
            bijbelplaats: "1 Korintiërs 13:13"
        },
        {
            vraag: "Paulus noemt het goede nieuws een kostbare schat. Hij schrijft dat hij die schat met zich meedraagt in iets heel gewoons. Waarin draagt hij die schat?",
            antwoorden: ["In een gouden kist", "In een groot kasteel", "In kruiken van klei", "In een diepe put"],
            correct: "In kruiken van klei",
            bijbelplaats: "2 Korintiërs 4:7",
            uitleg: "Kruiken van klei waren heel gewoon en braken snel. Daarmee bedoelt Paulus zichzelf: een gewoon en kwetsbaar mens. Zo wordt duidelijk dat de grote kracht van het goede nieuws niet van hem komt, maar van God."
        },
        {
            vraag: "Paulus eindigt 2 Korintiërs met een zegen. Wat wenst hij de gelovigen toe?",
            antwoorden: ["De genade van Jezus, de liefde van God en de verbondenheid van de Geest", "Een goede oogst en mooi weer", "Een lang leven vol roem", "Zoveel wijsheid dat ze slimmer worden dan alle andere gelovigen"],
            correct: "De genade van Jezus, de liefde van God en de verbondenheid van de Geest",
            bijbelplaats: "2 Korintiërs 13:13",
            uitleg: "In deze zegen noemt Paulus Jezus, God de Vader en de Heilige Geest vlak na elkaar. Daarom is het een van de bekendste teksten over de Drie-eenheid. In veel kerken klinkt deze zegen nog steeds tijdens de viering."
        },
        {
            vraag: "Voor sommige mensen is de boodschap van het kruis onzin, schrijft Paulus. Maar wat is die boodschap voor wie erin gelooft?",
            antwoorden: ["Gods kracht", "Een struikelblok", "Gods wet", "Gods belofte"],
            correct: "Gods kracht",
            bijbelplaats: "1 Korintiërs 1:18"
        },
        {
            vraag: "Omdat Jezus is opgestaan, hoeft wie bij Hem hoort niet bang te zijn voor de dood. Wat roept Paulus de dood toe?",
            antwoorden: ["Dood, waar is je overwinning?", "Dood, jij bent de sterkste van allemaal", "Dood, jij wint het altijd", "Dood, niemand kan jou verslaan"],
            correct: "Dood, waar is je overwinning?",
            bijbelplaats: "1 Korintiërs 15:55-57"
        },
        {
            vraag: "Paulus schrijft dat ons lichaam met de jaren zwakker wordt, maar dat er vanbinnen iets anders gebeurt. Wat gebeurt er dan vanbinnen?",
            antwoorden: ["Vanbinnen worden we elke dag vernieuwd", "Vanbinnen worden we ook zwakker", "Er verandert niets", "Vanbinnen gaan we ons steeds meer zorgen maken"],
            correct: "Vanbinnen worden we elke dag vernieuwd",
            bijbelplaats: "2 Korintiërs 4:16"
        },
        {
            vraag: "Paulus had een \"doorn in zijn vlees\", iets moeilijks dat bleef. Wat vroeg hij God?",
            antwoorden: ["Of het nog moeilijker mocht worden", "Of God het wilde weghalen", "Of iemand anders het mocht krijgen", "Of hij het voor altijd mocht houden"],
            correct: "Of God het wilde weghalen",
            bijbelplaats: "2 Korintiërs 12:7-9",
            uitleg: "Wat die doorn precies was, vertelt Paulus niet. Sommigen denken aan een ziekte, anderen aan mensen die hem steeds tegenwerkten. Paulus vroeg God drie keer om het weg te halen. Maar God antwoordde: \"Mijn genade is genoeg voor je.\""
        },
        {
            vraag: "Paulus schrijft dat de gelovigen zelf een soort \"brief\" zijn. Waarmee is die geschreven?",
            antwoorden: ["Met gewone inkt", "Met een pen op papier", "Door Gods Geest, in hun hart", "Met verf op een muur"],
            correct: "Door Gods Geest, in hun hart",
            bijbelplaats: "2 Korintiërs 3:3"
        },
        {
            vraag: "Paulus sluit het grote hoofdstuk over de opstanding in zijn eerste brief aan de Korintiërs af met een bemoediging. Wat zegt hij daar over hun werk voor God?",
            antwoorden: ["Dat het nooit voor niets is", "Dat het zinloos is", "Dat alleen sterke mensen het mogen doen", "Dat ze er flink voor betaald zullen krijgen"],
            correct: "Dat het nooit voor niets is",
            bijbelplaats: "1 Korintiërs 15:58"
        },
        {
            vraag: "Paulus begint zijn brief door de Korintiërs \"heiligen\" te noemen — en bespreekt daarna bladzijdenlang hun ruzies. Wat betekende dat woord bij hem?",
            antwoorden: ["Apart gezet voor God; Paulus noemt zo alle gelovigen", "Mensen die nog nooit iets verkeerds hadden gedaan", "De leiders die het bestuur van de gemeente vormden", "Gelovigen die al gestorven en begraven waren"],
            correct: "Apart gezet voor God; Paulus noemt zo alle gelovigen",
            bijbelplaats: "1 Korintiërs 1:2",
            uitleg: "Het woord heilig zegt in de eerste plaats niet hoe braaf iemand is, maar bij wie hij hoort: apart gezet voor God. Daarom kan Paulus de gemeente in Korinte zo aanspreken en meteen daarna schrijven wat er allemaal misgaat. Het is dus een begin en geen eindstand — hij roept hen in dezelfde brief op om ook echt zo te gaan leven. Later gingen vooral de katholieke en de orthodoxe kerk het woord ook gebruiken voor bijzondere gelovigen uit het verleden, zoals de heilige Franciscus. Maar in deze brief bedoelt Paulus alle gelovigen in Korinte."
        },
        {
            vraag: "In Korinte vroegen gelovigen zich af of ze vlees mochten eten \"dat aan afgoden geofferd was\". Hoe kwam dat vlees bij hen op tafel?",
            antwoorden: ["Wat van de tempeloffers overbleef, ging naar de markt", "De priesters deelden het gratis uit aan de armen van de stad", "Elke slager moest zijn vee laten wijden", "Dat gebeurde niet, het werd alleen in de tempel zelf gegeten"],
            correct: "Wat van de tempeloffers overbleef, ging naar de markt",
            bijbelplaats: "1 Korintiërs 8:1; 10:25-28",
            uitleg: "In een stad als Korinte werden veel dieren geslacht als offer voor een god. Een deel werd op het altaar verbrand, een deel was voor de priesters, en wat overbleef werd opgediend in de eetzalen bij de tempel of ging naar de vleesmarkt. Daar lag het naast vlees dat nooit geofferd was, dus wie vlees kocht, wist vaak niet waar het vandaan kwam. Voor de eerste christenen was dit geen theorie maar een dagelijkse vraag: kun je op de markt kopen, en kun je bij iemand gaan eten die je uitnodigt?"
        },
        {
            vraag: "Aan het slot van zijn brief schrijft Paulus één woord in het Aramees: \"Maranata\". Wat betekent het?",
            antwoorden: ["Kom, Heer!", "Vrede zij met u", "Wees waakzaam", "God is trouw"],
            correct: "Kom, Heer!",
            bijbelplaats: "1 Korintiërs 16:22",
            uitleg: "Je kunt dit Aramese woord op twee manieren opdelen: marana tha, \"Kom, Heer!\", of maran atha, \"Onze Heer komt\". De meeste vertalingen kiezen \"Kom, Heer!\", omdat aan het eind van Openbaring hetzelfde gebed in het Grieks staat: \"Kom, Heer Jezus!\" (Openbaring 22:20). De eerste christenen baden het al bij hun samenkomsten."
        },
        {
            vraag: "Paulus schrijft dat God de Geest als onderpand heeft gegeven. Wat bedoelt Paulus met dat woord?",
            antwoorden: ["Een eerste deel dat je alvast krijgt, als zekerheid dat de rest volgt", "Een geschenk dat je terug moet geven als je het niet goed gebruikt", "Een boek waarin alle beloften zijn opgeschreven", "Een bewijs dat een schuld helemaal is afbetaald"],
            correct: "Een eerste deel dat je alvast krijgt, als zekerheid dat de rest volgt",
            bijbelplaats: "2 Korintiërs 1:22; 5:5",
            uitleg: "In gewoon Nederlands is een onderpand iets wat je afgeeft als zekerheid en later weer terugkrijgt. Het Griekse woord dat Paulus gebruikt, betekent iets anders: een eerste betaling, als belofte dat de rest nog komt. Zo is de Geest die christenen nu al krijgen een voorproefje van alles wat God nog gaat geven."
        },
        {
            vraag: "In de eerste brief aan de Korintiërs geeft Paulus vooral antwoord op vragen en problemen van de gemeente. Welk onderwerp neemt in de tweede brief aan de Korintiërs veel meer ruimte in?",
            antwoorden: ["Paulus zelf: hij legt uit waarom hij echt een apostel is en vertelt over zijn zwakheid en zijn lijden", "Hoe de gemeente een schip moest kopen om het evangelie over zee te brengen", "Een lijst van alle koningen van Israël, van Saul tot de laatste koning", "Welke dieren Noach in de ark meenam en hoe hij ze te eten gaf"],
            correct: "Paulus zelf: hij legt uit waarom hij echt een apostel is en vertelt over zijn zwakheid en zijn lijden",
            bijbelplaats: "1 Korintiërs 1:11; 7:1 · 2 Korintiërs 10:7-8; 11:23-30; 12:9-10"
        },
        {
            vraag: "Paulus schreef de gemeente in Korinte meer brieven dan de twee die in de Bijbel staan. Hoe weten we dat?",
            antwoorden: ["Paulus noemt in zijn brieven zelf een eerdere brief die hij hun al had geschreven", "Lucas vertelt het in de Handelingen van de apostelen", "De derde brief aan de Korintiërs staat, als bijlage, achter in het boek Openbaring", "De gemeente in Korinte hing al zijn brieven op in de synagoge"],
            correct: "Paulus noemt in zijn brieven zelf een eerdere brief die hij hun al had geschreven",
            bijbelplaats: "1 Korintiërs 5:9",
            uitleg: "In 1 Korintiërs 5:9 schrijft Paulus dat hij hun al eerder een brief had gestuurd. Die brief is niet bewaard gebleven."
        },
        {
            vraag: "Paulus schrijft in zijn tweede brief aan de Korintiërs dat hij vijf keer \"veertig slagen min één\" heeft gekregen. Waarom was het er één minder dan veertig?",
            antwoorden: ["De wet stond hoogstens veertig slagen toe, en zo bleef men daar zeker onder", "Paulus kreeg één slag minder omdat hij Romeins burger was", "Veertig was een heilig getal, en dat mocht niet bij een straf gebruikt worden", "Degene die sloeg, raakte na negenendertig slagen altijd de tel kwijt"],
            correct: "De wet stond hoogstens veertig slagen toe, en zo bleef men daar zeker onder",
            bijbelplaats: "2 Korintiërs 11:24 · Deuteronomium 25:3",
            uitleg: "De wet van Mozes zegt dat iemand die gestraft wordt niet meer dan veertig slagen mag krijgen, zodat hij niet vernederd wordt. De Joodse wetgeleerden lazen die woorden zo dat het er negenendertig moesten zijn; zo staat het in de Misjna, het oudste boek met hun uitleg van de wet. Vaak wordt er ook bij gezegd dat men zo nooit per ongeluk over de grens van veertig heen ging. Het was een straf die de synagoge gaf, binnen de eigen gemeenschap."
        }
    ]
};

// =====================================================================
// Galaten — vragenpool (39 vragen: beginner 12, advanced 12, expert 15)
// Formaat gelijk aan de evangeliën. vragenData bestaat hier al.
// =====================================================================
vragenData["Galaten"] = {
    beginner: [
        {
            vraag: "Wie schreef de brief aan de Galaten?",
            antwoorden: ["Petrus", "Paulus", "Johannes", "Lucas"],
            correct: "Paulus",
            bijbelplaats: "Galaten 1:1"
        },
        {
            vraag: "Paulus gebruikt het beeld van een zware last die iemand moet dragen. Wat moeten gelovigen doen als een ander het moeilijk heeft?",
            antwoorden: ["Elkaars lasten dragen, en zo elkaar helpen", "Wachten tot hij het zelf oplost", "De ander eraan herinneren dat het zijn eigen schuld is", "Er maar niet over praten"],
            correct: "Elkaars lasten dragen, en zo elkaar helpen",
            bijbelplaats: "Galaten 6:2"
        },
        {
            vraag: "Wat deed Paulus met de volgelingen van Jezus voordat hij zelf in Jezus ging geloven?",
            antwoorden: ["Hij vervolgde hen en deed hun veel kwaad", "Hij leerde juist alles van hen over Jezus", "Hij kende hen nog niet en wilde dat ook niet", "Hij hielp hen om hun gemeente op te bouwen"],
            correct: "Hij vervolgde hen en deed hun veel kwaad",
            bijbelplaats: "Galaten 1:13"
        },
        {
            vraag: "Wat is het goede nieuws dat Paulus brengt?",
            antwoorden: ["Dat je je precies aan alle regels van de wet moet houden", "Dat je bij God mág horen door op Jezus te vertrouwen", "Dat je ver moet reizen, want iedereen moet een keer naar Jeruzalem", "Dat je alles alleen moet doen, zonder hulp van anderen"],
            correct: "Dat je bij God mág horen door op Jezus te vertrouwen",
            bijbelplaats: "Galaten 2:16"
        },
        {
            vraag: "Wat zijn alle gelovigen door hun geloof in Christus Jezus?",
            antwoorden: ["Vreemden", "Dienaren van de keizer", "Kinderen van God", "Gasten op bezoek"],
            correct: "Kinderen van God",
            bijbelplaats: "Galaten 3:26"
        },
        {
            vraag: "Paulus noemt drie paren mensen die in Christus allemaal één zijn. Welke drie paren noemt hij?",
            antwoorden: ["Jood en Griek, slaaf en vrije, man en vrouw", "Priester en gewone gelovige, geleerde en leerling, stad en dorp", "Jood en Samaritaan, kind en volwassene, herder en boer", "Romein en Griek, soldaat en burger, koopman en klant"],
            correct: "Jood en Griek, slaaf en vrije, man en vrouw",
            bijbelplaats: "Galaten 3:28"
        },
        {
            vraag: "Paulus schrijft dat de gelovigen tot vrijheid geroepen zijn. Waarvoor moeten ze die vrijheid gebruiken?",
            antwoorden: ["Om elkaar met liefde te dienen", "Om te doen waar je zelf zin in hebt, wat het ook is", "Om alleen voor jezelf te zorgen", "Om je niets van anderen aan te trekken"],
            correct: "Om elkaar met liefde te dienen",
            bijbelplaats: "Galaten 5:13"
        },
        {
            vraag: "Paulus noemt negen goede dingen die groeien als je je door Gods Geest laat leiden. Hoe noemt hij die negen samen?",
            antwoorden: ["De vrucht van de Geest", "De gaven van de apostelen", "De wet van Mozes", "De gaven van de Geest"],
            correct: "De vrucht van de Geest",
            bijbelplaats: "Galaten 5:22",
            uitleg: "Paulus schrijft \"de vrucht\", niet \"de vruchten\". Vlak ervoor noemt hij de verkeerde dingen wél in het meervoud: de werken van het vlees, dus wat een mens doet als hij alleen zijn eigen verkeerde verlangens volgt. De negen eigenschappen horen bij elkaar als één vrucht die de Geest laat groeien, en ze versterken elkaar."
        },
        {
            vraag: "Hoe wist Paulus zo zeker dat zijn boodschap klopte?",
            antwoorden: ["Hij had het bedacht", "Hij had het uit een boek", "Hij had het van Jezus Christus zelf gekregen", "Hij had het geleerd van de apostelen in Jeruzalem"],
            correct: "Hij had het van Jezus Christus zelf gekregen",
            bijbelplaats: "Galaten 1:11-12"
        },
        {
            vraag: "Paulus schrijft dat we goed moeten doen zolang we daar de kans voor hebben. Voor wie moeten we dat doen?",
            antwoorden: ["Voor wie ons eerst iets goeds heeft gedaan", "Alleen voor mensen die we niet kennen", "Voor iedereen, en zeker voor andere gelovigen", "Alleen voor onszelf en onze eigen familie"],
            correct: "Voor iedereen, en zeker voor andere gelovigen",
            bijbelplaats: "Galaten 6:10"
        },
        {
            vraag: "Aan het begin van zijn brief wenst Paulus de Galaten iets toe. Wat wenst hij hun toe?",
            antwoorden: ["Genade en vrede van God", "Een lang en makkelijk leven", "Een goede gezondheid", "Altijd je zin krijgen"],
            correct: "Genade en vrede van God",
            bijbelplaats: "Galaten 1:3"
        },
        {
            vraag: "Paulus schrijft meteen aan het begin van zijn brief aan de Galaten dat Jezus Zichzelf heeft gegeven. Waarvoor deed Hij dat?",
            antwoorden: ["Om ons te bevrijden uit de macht van het kwaad", "Om de Romeinen uit het land te verjagen", "Om ervoor te zorgen dat iedereen zich weer streng aan de wet van Mozes hield", "Om een eind te maken aan de honger in het land"],
            correct: "Om ons te bevrijden uit de macht van het kwaad",
            bijbelplaats: "Galaten 1:4"
        }
    ],
    advanced: [
        {
            vraag: "Paulus vat de hele wet samen in één gebod. Welk gebod is dat?",
            antwoorden: ["Heb je naaste lief als jezelf", "Houd je precies aan alle regels en feesten", "Breng elke dag een offer", "Ken de hele wet uit je hoofd"],
            correct: "Heb je naaste lief als jezelf",
            bijbelplaats: "Galaten 5:14"
        },
        {
            vraag: "Paulus schrijft iets opvallends over zijn eigen leven: hij zegt dat hij eigenlijk niet meer zelf leeft. Wat bedoelt hij daarmee?",
            antwoorden: ["Christus leeft in hem; zijn oude leven ging met Christus mee het kruis op", "Hij woont niet meer op zichzelf, maar trekt rond en logeert bij andere gelovigen", "Hij is oud geworden en denkt dat hij niet lang meer te leven heeft", "Hij leeft alleen nog voor zijn werk en heeft weinig tijd meer voor iets anders"],
            correct: "Christus leeft in hem; zijn oude leven ging met Christus mee het kruis op",
            bijbelplaats: "Galaten 2:20"
        },
        {
            vraag: "Paulus gebruikt het beeld van zaaien en oogsten. Wat bedoelt hij daarmee?",
            antwoorden: ["Wat je doet, heeft gevolgen; doe daarom het goede", "Je moet vooral in het juiste seizoen zaaien en oogsten", "Als je veel oogst, kun je veel eten", "Iedere gelovige moet een eigen moestuin hebben"],
            correct: "Wat je doet, heeft gevolgen; doe daarom het goede",
            bijbelplaats: "Galaten 6:7-9"
        },
        {
            vraag: "Wat zegt Paulus dat je moet blijven doen, ook als het moeilijk wordt?",
            antwoorden: ["Blijven wachten tot iemand anders het probleem oplost", "Niet moe worden van het goeddoen", "Zorgen dat anderen zien hoeveel moeite je doet", "Wachten tot je weer zin krijgt om iets goeds te doen"],
            correct: "Niet moe worden van het goeddoen",
            bijbelplaats: "Galaten 6:9"
        },
        {
            vraag: "In Antiochië at Petrus eerst gewoon samen met niet-Joodse gelovigen. Toen er Joodse gelovigen uit Jeruzalem kwamen, trok hij zich terug en at hij niet meer met de niet-Joden. Wat deed Paulus toen?",
            antwoorden: ["Hij sprak Petrus er openlijk op aan", "Hij zei niets, omdat Petrus eerder apostel was geworden dan hij", "Hij besloot voortaan zelf ook niet meer met niet-Joden te eten", "Hij vertrok uit Antiochië om verdere ruzie te voorkomen"],
            correct: "Hij sprak Petrus er openlijk op aan",
            bijbelplaats: "Galaten 2:11-14 · Handelingen 10:28",
            uitleg: "Veel Joden aten niet samen met niet-Joden, omdat die zich niet hielden aan de Joodse regels over eten. Petrus wist al dat God geen onderscheid maakt tussen mensen (Handelingen 10:28). Toch trok hij zich terug, omdat hij bang was voor mensen die vonden dat een Jood niet met niet-Joden mocht eten. Zo leek het alsof de niet-Joodse gelovigen er niet echt bij hoorden. Daarom sprak Paulus hem erop aan, waar iedereen bij was."
        },
        {
            vraag: "Paulus had de Galaten geleerd dat je door geloof in Jezus bij God mag horen. Maar daarna kwamen er leraren die zeiden dat geloven in Jezus niet genoeg was: je moest je óók aan de Joodse wet houden. Hoe reageerde Paulus daarop?",
            antwoorden: ["Hij was er fel op tegen: er is maar één echt evangelie", "Hij vond het prima; iedereen mocht daar zelf over beslissen", "Hij wist niet zeker welke boodschap de juiste was", "Hij vond dat de Galaten beide manieren maar moesten proberen"],
            correct: "Hij was er fel op tegen: er is maar één echt evangelie",
            bijbelplaats: "Galaten 1:6-7; 2:21",
            uitleg: "Er waren leraren naar Galatië gekomen die zeiden: geloven in Jezus is mooi, maar niet genoeg. Wie geen Jood was, moest zich ook laten besnijden en volgens de wet van Mozes gaan leven om echt bij God te horen. Paulus noemt dat een ander evangelie en wijst het scherp af. Als dat nodig zou zijn, dan zou wat Jezus heeft gedaan niet genoeg zijn."
        },
        {
            vraag: "Abraham vertrouwde op God, en daarom zag God hem als rechtvaardig. Wat leert Paulus daaruit?",
            antwoorden: ["Wie gelooft zoals Abraham, is een echt kind van Abraham", "Wie bij God wil horen, moet eerst van huis weggaan, net als Abraham", "Alleen wie van Abraham afstamt, is een echt kind van Abraham", "God zag Abraham als rechtvaardig omdat hij nooit iets verkeerd deed"],
            correct: "Wie gelooft zoals Abraham, is een echt kind van Abraham",
            bijbelplaats: "Galaten 3:6-9",
            uitleg: "Paulus bedoelt: wie gelooft, hoort bij de familie van Abraham, ook als hij geen Jood is. God had Abraham beloofd dat alle volken door hem gezegend zouden worden (Galaten 3:8). Die belofte geldt dus voor iedereen die gelooft."
        },
        {
            vraag: "Paulus schrijft dat God Zijn Zoon stuurde toen de tijd er rijp voor was. Hoe kwam Gods Zoon in de wereld?",
            antwoorden: ["Geboren uit een vrouw en onder de wet, zoals ieder Joods kind", "Geboren in het paleis van de koning, met alle eer die daarbij hoort", "Als een profeet die pas als volwassene voor het eerst optrad", "Als een engel die vanuit de hemel neerdaalde"],
            correct: "Geboren uit een vrouw en onder de wet, zoals ieder Joods kind",
            bijbelplaats: "Galaten 4:4"
        },
        {
            vraag: "Voor wie bij Christus Jezus hoort, is één ding echt belangrijk, schrijft Paulus. Wat is dat?",
            antwoorden: ["Geloof dat zich laat zien in liefde", "Hoeveel kennis je verzamelt", "Wat andere mensen van je vinden", "Uit welk land of volk je komt"],
            correct: "Geloof dat zich laat zien in liefde",
            bijbelplaats: "Galaten 5:6",
            uitleg: "Paulus schrijft dit over de vraag of niet-Joodse gelovigen besneden moesten worden. De besnijdenis was het teken waarmee Joodse jongens bij het verbond van God met Abraham gingen horen (Genesis 17). Paulus zegt: daar gaat het niet om. Het gaat om geloof dat zich laat zien in liefde."
        },
        {
            vraag: "Paulus schrijft wat helpt om niet toe te geven aan je eigen verkeerde verlangens. Wat raadt hij aan?",
            antwoorden: ["Doe extra je best om alle geboden van Mozes te houden", "Laat je hele leven leiden door de Geest van God", "Ga zo weinig mogelijk met andere mensen om", "Probeer er gewoon niet meer aan te denken"],
            correct: "Laat je hele leven leiden door de Geest van God",
            bijbelplaats: "Galaten 5:16"
        },
        {
            vraag: "Als iemand een fout maakt, hoe moet je hem dan weer op weg helpen?",
            antwoorden: ["Door hem flink toe te spreken, zodat hij het niet nog eens doet", "Door hem met vriendelijkheid en zachtmoedigheid te helpen", "Door hem een tijdje links te laten liggen, tot hij spijt krijgt", "Door het meteen aan iedereen in de gemeente te vertellen"],
            correct: "Door hem met vriendelijkheid en zachtmoedigheid te helpen",
            bijbelplaats: "Galaten 6:1"
        },
        {
            vraag: "Paulus wil nergens over opscheppen, op één ding na. Waar wil hij wél trots op zijn?",
            antwoorden: ["Op zijn eigen kracht", "Op zijn eigen slimheid", "Op het kruis van Jezus", "Op alle goede daden die hij zelf had gedaan"],
            correct: "Op het kruis van Jezus",
            bijbelplaats: "Galaten 6:14",
            uitleg: "Een kruis was in die tijd iets om je diep voor te schamen: zo strafte Rome misdadigers en opstandelingen. Toch wil Paulus alleen op het kruis van Jezus trots zijn, omdat Jezus daar Zijn leven gaf om de mensen te redden."
        }
    ],
    expert: [
        {
            vraag: "Paulus zegt dat hij niet probeert om bij mensen in de smaak te vallen. Bij wie wil hij het juist goed doen?",
            antwoorden: ["Bij de nieuwe leraren in Galatië", "Bij God", "Bij de mensen die het hardst roepen", "Bij de apostelen in Jeruzalem"],
            correct: "Bij God",
            bijbelplaats: "Galaten 1:10"
        },
        {
            vraag: "Paulus vertelt hoe God hém riep. Wat was Gods bedoeling met Paulus?",
            antwoorden: ["Dat hij het goede nieuws over Jezus zou brengen aan alle volken", "Dat hij een nieuw boek met strenge regels zou schrijven", "Dat hij de oude tempel opnieuw zou opbouwen", "Dat hij alleen in zijn eigen stad zou blijven"],
            correct: "Dat hij het goede nieuws over Jezus zou brengen aan alle volken",
            bijbelplaats: "Galaten 1:15-16 · Romeinen 11:13 · Handelingen 17:2",
            uitleg: "Paulus vertelde het goede nieuws aan iedereen, maar zijn grote opdracht lag buiten Israël. In Galaten 1:16 schrijft hij dat God hem riep om Jezus bekend te maken bij de volken die geen Joden waren. In zijn brief aan de Romeinen noemt hij zichzelf daarom een apostel voor de niet-Joodse volken (Romeinen 11:13). Toch ging hij in elke nieuwe stad eerst naar de synagoge, naar de Joden (Handelingen 17:2)."
        },
        {
            vraag: "In Antiochië trok Petrus zich terug van de maaltijden met niet-Joodse gelovigen, en de andere Joodse gelovigen deden mee. Paulus schrijft dat zelfs zijn eigen reisgenoot zich liet meeslepen. Wie was dat?",
            antwoorden: ["Barnabas", "Titus", "Timoteüs", "Silas"],
            correct: "Barnabas",
            bijbelplaats: "Galaten 2:1-3, 11-13 · Handelingen 13-14; 15:40; 16:1-3",
            uitleg: "Barnabas was de eerste reisgenoot van Paulus. Samen hadden ze het goede nieuws juist aan niet-Joden gebracht (Handelingen 13-14). Dat uitgerekend Barnabas nu niet meer met hen at, had Paulus niet verwacht. Daarom schrijft hij: zelfs Barnabas liet zich meeslepen. Silas en Timoteüs reisden pas later met Paulus mee. Titus was al eerder met hem meegereisd naar Jeruzalem, maar hij was zelf geen Jood (Galaten 2:1-3). Voor hem was er dus geen reden om zich af te zonderen."
        },
        {
            vraag: "Paulus vraagt verbaasd: \"Wie heeft jullie betoverd?\" Waarom is hij zo verbaasd?",
            antwoorden: ["Christus was hun duidelijk verkondigd, en tóch lieten ze hun redding van de wet afhangen", "Ze waren teruggekeerd naar het vereren van afgoden", "Ze hadden een eerdere brief van Paulus kwijtgemaakt", "Ze waren naar tovenaars en waarzeggers gaan luisteren"],
            correct: "Christus was hun duidelijk verkondigd, en tóch lieten ze hun redding van de wet afhangen",
            bijbelplaats: "Galaten 3:1-3"
        },
        {
            vraag: "Paulus gebruikt Abraham als voorbeeld van hoe je bij God hoort. Wat maakt Abraham juist tot dat voorbeeld?",
            antwoorden: ["Hij geloofde God, en dat geloof werd hem als gerechtigheid toegerekend", "Hij hield zich al trouw aan de Tien Geboden", "Hij liet zich besnijden, en daarom nam God hem aan", "Hij bouwde met zijn eigen handen de allereerste tempel voor God in Jeruzalem"],
            correct: "Hij geloofde God, en dat geloof werd hem als gerechtigheid toegerekend",
            bijbelplaats: "Galaten 3:6-7, 17 · Genesis 15:6",
            uitleg: "Paulus haalt hier Genesis 15:6 aan. Abraham kon zich nog niet aan de wet van Mozes houden: die kwam pas 430 jaar later (Galaten 3:17). Toch hoorde hij al bij God, omdat hij God geloofde."
        },
        {
            vraag: "Paulus haalt de profeet Habakuk aan om te laten zien dat je niet door de wet bij God gaat horen. Wat zegt dat citaat?",
            antwoorden: ["Wie rechtvaardig is, zal leven door geloof", "Wie de wet kent, zal leven door de wet", "Wie zich aan de geboden houdt, zal lang leven", "Wie volhoudt tot het einde, zal gered worden"],
            correct: "Wie rechtvaardig is, zal leven door geloof",
            bijbelplaats: "Galaten 3:11 · Habakuk 2:4"
        },
        {
            vraag: "Paulus zegt dat de wet vroeger een taak had, zoals een oppasser die op je let tot je groot genoeg bent. Wat gebeurde er toen Christus kwam?",
            antwoorden: ["Nu Christus er was, had de wet zijn taak als oppasser vervuld", "De wet werd juist nog veel strenger dan daarvoor", "De wet verdween, en niemand hoefde meer iets goeds te doen", "De wet ging voortaan alleen nog over eten en drinken"],
            correct: "Nu Christus er was, had de wet zijn taak als oppasser vervuld",
            bijbelplaats: "Galaten 3:24-25",
            uitleg: "Paulus gebruikt het woord \"paidagōgos\". Zo heette in die tijd een vertrouwde slaaf, vaak een ontwikkelde man, die op de zoons van een rijke familie lette. Hij bracht ze naar school en hield hun gedrag in de gaten, tot ze volwassen waren. Ons woord \"pedagoog\" komt ervan. Zo heeft de wet de mensen begeleid, tot Christus kwam."
        },
        {
            vraag: "God zond de Geest van Zijn Zoon in ons hart. Wat roept die Geest?",
            antwoorden: ["Abba, Vader!", "Heer, ontferm U!", "Halleluja!", "Vrede zij met u!"],
            correct: "Abba, Vader!",
            bijbelplaats: "Galaten 4:6 · Marcus 14:36",
            uitleg: "Abba is Aramees, de taal die Jezus sprak, en betekent \"vader\". Het was een vertrouwd woord waarmee kinderen hun vader aanspraken, ook als ze al volwassen waren. Jezus bad zelf zo in de hof van Getsemane (Marcus 14:36). Door de Geest mogen wij God net zo aanspreken."
        },
        {
            vraag: "Paulus zegt dat je geen slaaf meer bent, maar een kind van God. Wat hoort daar ook bij?",
            antwoorden: ["Je bent erfgenaam: wat God aan Zijn kinderen belooft, is ook voor jou", "Je mag voortaan zelf kiezen welke regels je volgt", "Je hoeft nooit meer iets voor een ander te doen", "Je staat nu een stuk hoger dan de mensen die de wet nog volgen"],
            correct: "Je bent erfgenaam: wat God aan Zijn kinderen belooft, is ook voor jou",
            bijbelplaats: "Galaten 4:7"
        },
        {
            vraag: "Paulus waarschuwt met een beeld: \"Een beetje zuurdesem doorzuurt het hele deeg.\" Wat bedoelt hij?",
            antwoorden: ["Eén verkeerde leer kan de hele gemeente aantasten", "Kleine fouten maken uiteindelijk toch niet uit", "Je moet altijd genoeg brood bakken voor iedereen", "God zorgt er altijd voor dat er eten is"],
            correct: "Eén verkeerde leer kan de hele gemeente aantasten",
            bijbelplaats: "Galaten 5:9"
        },
        {
            vraag: "Paulus noemt negen mooie dingen die groeien als de Geest je leidt: de \"vrucht van de Geest\". Welke noemt hij als eerste?",
            antwoorden: ["Liefde", "Vreugde", "Vrede", "Geduld"],
            correct: "Liefde",
            bijbelplaats: "Galaten 5:22"
        },
        {
            vraag: "Paulus zegt met het beeld van zaaien en oogsten dat je op twee manieren kunt leven. Welke twee manieren zijn dat?",
            antwoorden: ["Je kunt je laten leiden door je verkeerde verlangens, óf door Gods Geest", "Je kunt 's ochtends óf 's avonds zaaien", "Je kunt op klei óf op zand zaaien", "Je kunt op vruchtbare grond zaaien óf juist op de harde, droge grond ernaast"],
            correct: "Je kunt je laten leiden door je verkeerde verlangens, óf door Gods Geest",
            bijbelplaats: "Galaten 6:7-8"
        },
        {
            vraag: "Paulus schrijft over de besnijdenis, een belangrijk Joods teken van het verbond met God. Hij zegt dat besneden of onbesneden zijn niet het belangrijkste is. Wat telt wél?",
            antwoorden: ["Hoe oud je bent en hoe lang je al gelooft", "Dat je een nieuwe schepping bent", "Of je Grieks of Hebreeuws spreekt", "Hoe vaak je naar de tempel bent geweest"],
            correct: "Dat je een nieuwe schepping bent",
            bijbelplaats: "Galaten 6:15 · 2 Korintiërs 5:17",
            uitleg: "Met een nieuwe schepping bedoelt Paulus: wie bij Christus hoort, krijgt van God een nieuw begin. God maakt hem van binnen nieuw (2 Korintiërs 5:17)."
        },
        {
            vraag: "Paulus sluit zijn brief af: \"ik draag de merktekens van Jezus in mijn lichaam\". Waaraan deed dat toen denken?",
            antwoorden: ["Aan een teken waaraan je zag bij wie iemand hoorde", "Aan de tatoeage van een zeeman die al in veel havens was geweest", "Aan het sieraad van een vrijgelaten gevangene", "Aan de kleuren waaraan je zag uit welke stad iemand kwam"],
            correct: "Aan een teken waaraan je zag bij wie iemand hoorde",
            bijbelplaats: "Galaten 6:17",
            uitleg: "In die tijd kregen slaven soms een merkteken met de naam van hun eigenaar. Paulus bedoelt de littekens die hij had overgehouden aan vervolging en mishandelingen vanwege zijn werk voor Jezus. Hij noemt ze zijn \"merktekens van Jezus\": tekens aan zijn lichaam die lieten zien bij wie hij hoorde."
        },
        {
            vraag: "Paulus schrijft: kijk eens met wat grote letters ik jullie eigenhandig schrijf. Waarom is dat bijzonder?",
            antwoorden: ["Paulus liet zijn brieven meestal opschrijven door een schrijver; dit slot schreef hij zelf", "Hij was zijn bril kwijt en kon niet kleiner schrijven", "Grote letters betekenden dat de brief voorgelezen moest worden", "Hij had geen inkt meer en moest krassen in het papier"],
            correct: "Paulus liet zijn brieven meestal opschrijven door een schrijver; dit slot schreef hij zelf",
            bijbelplaats: "Galaten 6:11 · Romeinen 16:22 · 2 Tessalonicenzen 3:17",
            uitleg: "Paulus dicteerde zijn brieven meestal aan een schrijver. In de brief aan de Romeinen doet die schrijver, Tertius, zelfs een eigen groet (Romeinen 16:22). Het slot schreef Paulus vaak eigenhandig, als een handtekening. Hij noemt dat zelf het kenmerk van al zijn brieven (2 Tessalonicenzen 3:17)."
        }
    ]
};

// =====================================================================
// Efeziërs — vragenpool (50 vragen: beginner 12, advanced 20, expert 18)
// Formaat gelijk aan de evangeliën. vragenData bestaat hier al.
// =====================================================================
vragenData["Efeziërs"] = {
    beginner: [
        {
            vraag: "Wie schreef de brief aan de Efeziërs?",
            antwoorden: ["Petrus", "Paulus", "Johannes", "Lucas"],
            correct: "Paulus",
            bijbelplaats: "Efeziërs 1:1"
        },
        {
            vraag: "Paulus schrijft hoe gelovigen met elkaar om moeten gaan. Hij noemt drie dingen: goed zijn voor elkaar, met elkaar meeleven, en nog iets. Wat is dat derde?",
            antwoorden: ["Elkaar vergeven, zoals God jou vergeven heeft", "Elkaar overtreffen in zoveel mogelijk goede daden", "Elkaar steeds wijzen op wat ze fout doen", "Elkaar zoveel mogelijk met rust laten"],
            correct: "Elkaar vergeven, zoals God jou vergeven heeft",
            bijbelplaats: "Efeziërs 4:32"
        },
        {
            vraag: "Door wie krijgen we vergeving van onze zonden?",
            antwoorden: ["Door Mozes", "Door Jezus", "Door Abraham", "Door de engelen"],
            correct: "Door Jezus",
            bijbelplaats: "Efeziërs 1:7"
        },
        {
            vraag: "Waarom koos God ons uit, schrijft Paulus?",
            antwoorden: ["Omdat we het verdienden", "Omdat we beter waren dan anderen", "Omdat Hij ons liefheeft", "Omdat we er zelf om vroegen"],
            correct: "Omdat Hij ons liefheeft",
            bijbelplaats: "Efeziërs 1:4-5"
        },
        {
            vraag: "Wat raadt Paulus aan over boos zijn?",
            antwoorden: ["Doe niets verkeerds als je boos bent, en blijf niet boos tot de zon ondergaat", "Blijf net zo lang boos tot de ander toegeeft", "Doe gewoon iets vervelends terug", "Krop je boosheid op en hou je net zo lang in totdat je ontploft"],
            correct: "Doe niets verkeerds als je boos bent, en blijf niet boos tot de zon ondergaat",
            bijbelplaats: "Efeziërs 4:26 · Marcus 3:5",
            uitleg: "Boos worden is niet altijd verkeerd: ook Jezus werd soms boos (Marcus 3:5). Maar laat je boosheid je niet tot iets slechts brengen, en maak het goed voordat de dag voorbij is."
        },
        {
            vraag: "Paulus schrijft iets aan de kinderen en iets aan hun ouders. Wat vraagt hij van hen?",
            antwoorden: ["Kinderen luisteren naar hun ouders, en vaders voeden hun kinderen goed op", "Kinderen mogen altijd zelf bepalen wat ze doen", "Ouders moeten hun kinderen vooral streng straffen", "Ouders bepalen echt alles en kinderen mogen nooit iets zelf beslissen"],
            correct: "Kinderen luisteren naar hun ouders, en vaders voeden hun kinderen goed op",
            bijbelplaats: "Efeziërs 6:1-4",
            uitleg: "Paulus spreekt de kinderen hier zelf aan. Zijn brief werd voorgelezen als de gemeente bij elkaar kwam, en de kinderen waren daar gewoon bij. Hij vraagt de kinderen om hun vader en moeder te eren. En hij vraagt de vaders om hun kinderen goed op te voeden en hun te leren wie de Heer is. Zo hebben ze allebei een taak tegenover elkaar."
        },
        {
            vraag: "Paulus schrijft dat gelovigen elkaar geen leugens moeten vertellen. Wat moet je in plaats daarvan doen?",
            antwoorden: ["De waarheid zeggen en eerlijk zijn tegen elkaar", "Liever helemaal niets meer zeggen", "Elkaar alleen maar complimenten geven, ook als ze niet waar zijn", "Alle geheimen die je te horen krijgt aan iedereen doorvertellen"],
            correct: "De waarheid zeggen en eerlijk zijn tegen elkaar",
            bijbelplaats: "Efeziërs 4:25"
        },
        {
            vraag: "Paulus zegt: leg je oude, verkeerde gewoonten af, net als oude kleren. Wat trek je daarvoor in de plaats aan?",
            antwoorden: ["Een nieuw leven, zoals God het bedoeld heeft", "Precies dezelfde oude gewoonten weer", "Hele mooie nieuwe kleren", "Een kostuum om je te verkleden en je anders voor te doen"],
            correct: "Een nieuw leven, zoals God het bedoeld heeft",
            bijbelplaats: "Efeziërs 4:22-24"
        },
        {
            vraag: "Paulus schrijft dat de gelovigen vol mogen zijn van Gods Geest. Wat mogen ze dan samen doen?",
            antwoorden: ["Samen zingen voor God, met psalmen en liederen", "Samen mopperen en klagen", "Samen ruzie maken over wie er gelijk heeft", "Samen stil zitten en niets doen"],
            correct: "Samen zingen voor God, met psalmen en liederen",
            bijbelplaats: "Efeziërs 5:18-19"
        },
        {
            vraag: "Paulus zegt dat gelovigen samen moeten opgroeien naar het voorbeeld van één iemand. Wie is dat?",
            antwoorden: ["Johannes de Doper", "Christus", "Paulus zelf", "Koning David"],
            correct: "Christus",
            bijbelplaats: "Efeziërs 4:13"
        },
        {
            vraag: "Hoe vaak en waarvoor moeten gelovigen God danken, zegt Paulus?",
            antwoorden: ["Altijd, en voor alles", "Bijna nooit, want God weet het toch al", "Alleen op zondag", "Alleen als het goed gaat"],
            correct: "Altijd, en voor alles",
            bijbelplaats: "Efeziërs 5:20"
        },
        {
            vraag: "Paulus schrijft dat we gered zijn \"uit genade\". Wat betekent dat?",
            antwoorden: ["Het is een geschenk van God; je kunt het niet zelf verdienen", "Je moet er je hele leven lang heel erg hard voor blijven werken", "Alleen wie nooit iets fout doet, wordt gered", "Je moet er veel geld voor betalen"],
            correct: "Het is een geschenk van God; je kunt het niet zelf verdienen",
            bijbelplaats: "Efeziërs 2:8-9"
        }
    ],
    advanced: [
        {
            vraag: "Paulus schrijft dat gelovigen door God zijn \"verzegeld\", als teken dat ze bij Hem horen. Waarmee zijn ze verzegeld?",
            antwoorden: ["Met de Heilige Geest", "Met een teken op hun voorhoofd", "Met een brief die Paulus zelf ondertekende", "Met olie uit de tempel"],
            correct: "Met de Heilige Geest",
            bijbelplaats: "Efeziërs 1:13"
        },
        {
            vraag: "Paulus schrijft hoe gelovigen met elkaar moeten praten. Wat voor woorden moeten dat zijn?",
            antwoorden: ["Woorden die de ander opbouwen en goeddoen", "Woorden die alleen over God gaan", "Woorden waarmee je laat zien dat je gelijk hebt", "Woorden die grappig zijn, ook als ze een ander kwetsen"],
            correct: "Woorden die de ander opbouwen en goeddoen",
            bijbelplaats: "Efeziërs 4:29"
        },
        {
            vraag: "Paulus schrijft dat God een geheim heeft bekendgemaakt dat eeuwenlang verborgen was. Wat is dat geheim?",
            antwoorden: ["Dat ook niet-Joden door Christus samen met de Joden delen in Gods beloften", "Dat niemand precies weet wanneer Jezus terugkomt", "Dat de tempel op een dag zou worden afgebroken", "Dat God een nieuwe wet zou geven, strenger dan die van Mozes"],
            correct: "Dat ook niet-Joden door Christus samen met de Joden delen in Gods beloften",
            bijbelplaats: "Efeziërs 3:5-6, 9"
        },
        {
            vraag: "Paulus vergelijkt de liefde tussen man en vrouw met iets veel groters. Waarmee vergelijkt hij die?",
            antwoorden: ["Met de liefde tussen Christus en de kerk", "Met de vriendschap tussen twee koningen", "Met de band tussen een leraar en zijn leerling", "Met de trouw van een dienaar aan zijn heer"],
            correct: "Met de liefde tussen Christus en de kerk",
            bijbelplaats: "Efeziërs 5:25, 32"
        },
        {
            vraag: "Paulus zegt tegen de gelovigen dat zij de wapenrusting van God moeten aandoen. Waarvoor hebben zij die nodig?",
            antwoorden: ["Om staande te blijven tegen het kwaad", "Om oorlog te voeren tegen mensen", "Om indruk te maken op andere mensen", "Gewoon zomaar, dan zie je er leuk uit"],
            correct: "Om staande te blijven tegen het kwaad",
            bijbelplaats: "Efeziërs 6:11"
        },
        {
            vraag: "Paulus schrijft dat gelovigen het voorbeeld van God mogen volgen, zoals kinderen dat van hun vader doen. Hoe moeten ze dan leven?",
            antwoorden: ["In liefde, zoals Christus ons heeft liefgehad", "Streng, zodat niemand iets op hen aan te merken heeft", "Stil en teruggetrokken, ver van andere mensen", "Zo voorzichtig mogelijk, om geen fouten te maken"],
            correct: "In liefde, zoals Christus ons heeft liefgehad",
            bijbelplaats: "Efeziërs 5:1-2"
        },
        {
            vraag: "Paulus schrijft dat Christus verschillende gelovigen bijzondere taken en gaven geeft. Waarvoor zijn die bedoeld?",
            antwoorden: ["Om alle gelovigen samen te laten groeien", "Om over op te scheppen", "Om alleen zelf beter te worden", "Zodat de andere gelovigen niets meer hoeven te doen"],
            correct: "Om alle gelovigen samen te laten groeien",
            bijbelplaats: "Efeziërs 4:11-12, 16",
            uitleg: "Paulus noemt apostelen, profeten, evangelisten, herders en leraars. Christus heeft hen gegeven om de gelovigen te leiden en te onderwijzen. Maar ook alle anderen helpen mee. Paulus vergelijkt de gelovigen met een lichaam waarin elk deel zijn eigen werk doet, zodat het hele lichaam groeit (Efeziërs 4:16)."
        },
        {
            vraag: "Paulus bidt dat de gelovigen leren begrijpen hoe breed, lang, hoog en diep iets is. Waar heeft hij het over?",
            antwoorden: ["De liefde van Christus", "De afmetingen van de tempel", "De afstand tussen Efeze en Jeruzalem", "De zee waar Paulus met zijn schip overheen reisde"],
            correct: "De liefde van Christus",
            bijbelplaats: "Efeziërs 3:18-19"
        },
        {
            vraag: "Paulus somt op wat alle gelovigen samen delen: één lichaam, één Geest, één Heer, één geloof, één doop, één God. Waarom noemt hij dat rijtje?",
            antwoorden: ["Om te laten zien dat gelovigen bij elkaar horen en één moeten blijven", "Om te laten zien hoeveel regels er zijn om te onthouden", "Om aan te geven dat er maar één gemeente in de stad mocht zijn", "Om te zeggen dat je maar één keer in je leven mag kiezen"],
            correct: "Om te laten zien dat gelovigen bij elkaar horen en één moeten blijven",
            bijbelplaats: "Efeziërs 4:4-6"
        },
        {
            vraag: "Paulus heeft de hele wapenrusting van God beschreven. Wat zegt hij dat de gelovigen daarbij steeds moeten blijven doen?",
            antwoorden: ["Bidden en daarbij waakzaam blijven", "Hun wapenrusting aan iedereen laten zien", "Iedere avond controleren of hun schild nog heel is", "Wachten tot de strijd vanzelf voorbijgaat"],
            correct: "Bidden en daarbij waakzaam blijven",
            bijbelplaats: "Efeziërs 6:18"
        },
        {
            vraag: "Wat zegt Paulus over hoe je je tijd gebruikt?",
            antwoorden: ["Gebruik je tijd goed en wijs", "Doe alles zo snel mogelijk, dan hou je tijd over", "Laat anderen je tijd bepalen", "Doe altijd alles op het laatste moment"],
            correct: "Gebruik je tijd goed en wijs",
            bijbelplaats: "Efeziërs 5:15-16"
        },
        {
            vraag: "Paulus zegt dat redding een geschenk van God is. Wat zegt hij direct daarna over goede daden?",
            antwoorden: ["God heeft ons een nieuw leven gegeven waarin we het goede mogen doen", "Goede daden zijn daarna helemaal niet meer belangrijk", "Je moet er zoveel mogelijk verzamelen om bij God te blijven horen", "Ze zijn vooral bedoeld om te laten zien dat je beter bent dan anderen"],
            correct: "God heeft ons een nieuw leven gegeven waarin we het goede mogen doen",
            bijbelplaats: "Efeziërs 2:8-10"
        },
        {
            vraag: "Paulus vergelijkt de gemeente — alle gelovigen samen, de kerk — met een gebouw. De hoeksteen is de eerste en belangrijkste steen van het fundament: alle andere stenen worden ernaar gericht. Wie is die hoeksteen?",
            antwoorden: ["Abraham", "Jezus Christus", "Mozes", "De apostelen en profeten"],
            correct: "Jezus Christus",
            bijbelplaats: "Efeziërs 2:20",
            uitleg: "Paulus noemt de apostelen en profeten het fundament van het gebouw. Maar de hoeksteen, de steen waar alles naar gericht wordt, is Christus Jezus zelf."
        },
        {
            vraag: "De gelovigen groeien samen uit tot één bijzonder gebouw. Wat voor gebouw worden ze, zegt Paulus?",
            antwoorden: ["Een tempel waarin God woont", "Een paleis voor de koning", "Een fort tegen de vijand", "Een school om les te krijgen"],
            correct: "Een tempel waarin God woont",
            bijbelplaats: "Efeziërs 2:21-22"
        },
        {
            vraag: "Paulus zegt dat we elkaar de waarheid mogen zeggen — maar wél in liefde. Wat betekent dat?",
            antwoorden: ["Eerlijk zijn, en het zeggen met liefde en zorg voor de ander", "Gewoon alles zeggen wat je vindt, ook als het hard aankomt", "Alleen zorgen dat je nooit meer liegt", "De waarheid maar beter voor jezelf houden"],
            correct: "Eerlijk zijn, en het zeggen met liefde en zorg voor de ander",
            bijbelplaats: "Efeziërs 4:15"
        },
        {
            vraag: "Wat bedoelt Paulus met \"leef als kinderen van het licht\"?",
            antwoorden: ["Doe wat goed, eerlijk en waar is", "Slaap overdag en blijf 's nachts wakker", "Draag alleen nog lichte, witte kleren", "Alleen naar buiten gaan als het licht is"],
            correct: "Doe wat goed, eerlijk en waar is",
            bijbelplaats: "Efeziërs 5:8-9"
        },
        {
            vraag: "Paulus knielt en bidt dat God de gelovigen van binnen sterk maakt. Waardoor worden zij sterk gemaakt?",
            antwoorden: ["Door alles voor hen makkelijk te maken", "Door Zijn Geest", "Door hun spieren sterk te maken", "Door alleen nog maar gezond voedsel te eten"],
            correct: "Door Zijn Geest",
            bijbelplaats: "Efeziërs 3:16"
        },
        {
            vraag: "Paulus zegt: laat je niet meeslepen door elke nieuwe leer, als een bootje op de golven. Wat moet je in plaats daarvan doen?",
            antwoorden: ["Elke nieuwe leer een eerlijke kans geven", "Bij de waarheid blijven", "Kiezen voor wat het spannendst klinkt", "Helemaal niemand meer geloven"],
            correct: "Bij de waarheid blijven",
            bijbelplaats: "Efeziërs 4:14"
        },
        {
            vraag: "Paulus bidt dat Christus in hun hart woont. Wat gebeurt er dan, zegt hij?",
            antwoorden: ["Ze staan vast geworteld in de liefde", "Ze weten meteen alle antwoorden op elke vraag", "Ze krijgen altijd hun zin", "Ze hoeven nooit meer iets moeilijks te doen"],
            correct: "Ze staan vast geworteld in de liefde",
            bijbelplaats: "Efeziërs 3:17"
        },
        {
            vraag: "Paulus zegt: je oude gewoonten afleggen is niet genoeg. Wat moet er ook nieuw worden, van binnen?",
            antwoorden: ["Je gedachten, je manier van denken", "Je naam, zodat niemand je meer herkent", "De vrienden en de mensen met wie je elke dag omgaat", "Je kleren, zodat je er netjes uitziet"],
            correct: "Je gedachten, je manier van denken",
            bijbelplaats: "Efeziërs 4:23"
        }
    ],
    expert: [
        {
            vraag: "Welk onderdeel van Gods wapenrusting hoort bij het geloof?",
            antwoorden: ["De helm", "Het schild", "De schoenen", "De gordel"],
            correct: "Het schild",
            bijbelplaats: "Efeziërs 6:16"
        },
        {
            vraag: "Waar staat het \"zwaard\" in de wapenrusting van God voor?",
            antwoorden: ["Het gebed", "Het woord van God", "Het geloof", "De waarheid"],
            correct: "Het woord van God",
            bijbelplaats: "Efeziërs 6:17"
        },
        {
            vraag: "In welke situatie bevond Paulus zich toen hij de brief aan de Efeziërs schreef?",
            antwoorden: ["Hij was op reis met een schip", "Hij zat gevangen", "Hij verbleef in een paleis", "Hij reisde door de woestijn"],
            correct: "Hij zat gevangen",
            bijbelplaats: "Efeziërs 3:1; 4:1; 6:20 · Handelingen 24:27; 28:30",
            uitleg: "Paulus noemt zichzelf in deze brief een gevangene en een gezant in ketenen. Ook de brieven aan de Filippenzen, de Kolossenzen en Filemon schreef hij als gevangene. Waar hij toen gevangenzat, schrijft hij niet. Handelingen vertelt dat hij twee jaar in Caesarea en daarna twee jaar in Rome gevangen zat. Volgens de overlevering schreef hij deze brieven in Rome."
        },
        {
            vraag: "Paulus schrijft aan de gelovigen die geen Jood waren dat zij geen vreemdelingen meer zijn. Wat zijn ze nu wel?",
            antwoorden: ["Huisgenoten van God, die er helemaal bij horen", "Gasten die af en toe op bezoek mogen komen", "Knechten die de Joodse gelovigen moeten helpen", "Burgers van het Romeinse Rijk"],
            correct: "Huisgenoten van God, die er helemaal bij horen",
            bijbelplaats: "Efeziërs 2:19 · Handelingen 22:28",
            uitleg: "Paulus schrijft: jullie zijn medeburgers van Gods volk en huisgenoten van God. Ze horen er dus helemaal bij, bij Gods volk én bij Zijn familie. Dat is iets anders dan Romeins burger zijn. Dat was Paulus zelf ook, maar daarmee hoorde je bij het rijk van de keizer."
        },
        {
            vraag: "Paulus schrijft ook aan slaven en hun meesters. Wat zegt hij tegen de meesters?",
            antwoorden: ["Behandel hen goed en dreig niet, want jullie hebben dezelfde Heer in de hemel", "Wees streng, anders luisteren ze niet", "Laat hen het zwaarste werk doen, daar zijn ze voor", "Stuur hen weg zodra ze een fout maken"],
            correct: "Behandel hen goed en dreig niet, want jullie hebben dezelfde Heer in de hemel",
            bijbelplaats: "Efeziërs 6:9",
            uitleg: "Een slaaf in het Romeinse Rijk was niet vrij: hij was eigendom van iemand anders. Slaven konden heel verschillende soorten werk doen, van zwaar lichamelijk werk tot werk als schrijver, boekhouder of leraar. Opvallend is dat Paulus hen rechtstreeks aanspreekt én tegen hun meesters zegt dat zij dezelfde Heer in de hemel hebben. Voor God staat de meester dus niet boven de slaaf."
        },
        {
            vraag: "Paulus sluit zijn gebed af met een lofprijzing op God. Wat zegt hij daarin over wat God kan doen?",
            antwoorden: ["Veel meer dan wij ooit kunnen vragen of bedenken", "Precies dat wat wij Hem vragen, niet meer", "Alleen wat wij zelf eerst verdiend hebben", "Alleen dingen die wij kunnen begrijpen"],
            correct: "Veel meer dan wij ooit kunnen vragen of bedenken",
            bijbelplaats: "Efeziërs 3:20"
        },
        {
            vraag: "Waar staat de \"helm\" in de wapenrusting van God voor?",
            antwoorden: ["De waarheid", "De redding", "Het geloof", "De vrede"],
            correct: "De redding",
            bijbelplaats: "Efeziërs 6:17"
        },
        {
            vraag: "Waar staan de \"schoenen\" in de wapenrusting voor?",
            antwoorden: ["Klaarstaan om het goede nieuws van vrede te brengen", "Hard kunnen wegrennen", "Mooi voor de dag komen", "Ongemerkt en zo stil mogelijk kunnen rondsluipen"],
            correct: "Klaarstaan om het goede nieuws van vrede te brengen",
            bijbelplaats: "Efeziërs 6:15"
        },
        {
            vraag: "Paulus schrijft aan gelovigen die geen Jood waren dat zij vroeger \"ver weg\" waren. Wat is er veranderd?",
            antwoorden: ["Ze zijn dichtbij gekomen, doordat Christus Zijn leven gaf", "Ze moesten zelf de lange weg terug afleggen", "Ze kwamen pas dichtbij na veel goede daden", "Ze waren verdwaald en vonden de weg niet terug"],
            correct: "Ze zijn dichtbij gekomen, doordat Christus Zijn leven gaf",
            bijbelplaats: "Efeziërs 2:13"
        },
        {
            vraag: "Paulus beschrijft eerst hoe ver de mensen van God af stonden. Dan draait hij de zin om met twee woorden: \"Maar God…\" Wat zegt hij daarna over Hem?",
            antwoorden: ["Dat Hij rijk is aan erbarmen en ons met een grote liefde heeft liefgehad", "Dat Hij streng is en alleen tevreden over wie alle regels houdt", "Dat Hij ver weg is en moeilijk te bereiken", "Dat Hij vriendelijk is voor wie het verdient"],
            correct: "Dat Hij rijk is aan erbarmen en ons met een grote liefde heeft liefgehad",
            bijbelplaats: "Efeziërs 2:4"
        },
        {
            vraag: "Paulus noemt een gebod waaraan een belofte verbonden is. Welk gebod is dat?",
            antwoorden: ["Houd de sabbat in ere", "Eer je vader en je moeder", "Steel niet", "Leg geen vals getuigenis af"],
            correct: "Eer je vader en je moeder",
            bijbelplaats: "Efeziërs 6:2-3",
            uitleg: "Bij het gebod \"Eer je vader en je moeder\" hoort een bijzondere belofte: dat het je goed zal gaan en dat je lang zult leven op aarde. Paulus haalt hier een gebod uit de wet van Mozes aan en wijst erop dat er meteen een belofte aan verbonden is."
        },
        {
            vraag: "Waar staat het \"borstpantser\" (harnas) van de wapenrusting voor?",
            antwoorden: ["De gerechtigheid", "De waarheid", "De redding", "De vrede"],
            correct: "De gerechtigheid",
            bijbelplaats: "Efeziërs 6:14"
        },
        {
            vraag: "Paulus zegt dat gelovigen in een echte strijd staan. Tegen wie of wat gaat die strijd eigenlijk?",
            antwoorden: ["Niet tegen mensen van vlees en bloed, maar tegen de machten van het kwaad", "Tegen valse profeten die het volk overal probeerden te misleiden", "Tegen wilde dieren en gevaren in de natuur", "Tegen mensen die er anders uitzien of anders geloven"],
            correct: "Niet tegen mensen van vlees en bloed, maar tegen de machten van het kwaad",
            bijbelplaats: "Efeziërs 6:12"
        },
        {
            vraag: "Paulus schrijft over Gods grote plan met de wereld. Wat wil God uiteindelijk in Christus bijeenbrengen?",
            antwoorden: ["Alles in de hemel en op aarde", "Alleen het volk Israël", "Alleen de mensen die in Efeze wonen", "Alle legers van het Romeinse Rijk"],
            correct: "Alles in de hemel en op aarde",
            bijbelplaats: "Efeziërs 1:10"
        },
        {
            vraag: "Waar staat de \"gordel\" in de wapenrusting van God voor?",
            antwoorden: ["De waarheid", "Het geloof", "De gerechtigheid", "De vrede"],
            correct: "De waarheid",
            bijbelplaats: "Efeziërs 6:14"
        },
        {
            vraag: "Paulus schrijft dat Christus \"de muur die scheiding maakte\" heeft afgebroken. Aan welke echte muur kan dit beeld de lezers hebben herinnerd?",
            antwoorden: ["Aan de afscheiding in de tempel waar niet-Joden niet voorbij mochten", "Aan de stadsmuur van Jeruzalem, met voor elk volk een eigen poort", "Aan een muur tussen de rijke en arme wijk", "Aan de muur rond het paleis van de Romeinse stadhouder"],
            correct: "Aan de afscheiding in de tempel waar niet-Joden niet voorbij mochten",
            bijbelplaats: "Efeziërs 2:14 · Handelingen 21:28-29",
            uitleg: "Op het tempelplein in Jeruzalem stond een stenen afscheiding waar niet-Joden niet voorbij mochten. Er stonden waarschuwingsborden bij; twee zulke inscripties zijn teruggevonden. Die muur kan Paulus' beeld heel herkenbaar hebben gemaakt. Zijn belangrijkste punt is dat Christus de scheiding tussen Joden en niet-Joden heeft doorbroken."
        },
        {
            vraag: "Paulus schrijft dat de gelovigen met de Geest \"verzegeld\" zijn. Wat deed men in die tijd met een zegel?",
            antwoorden: ["Men drukte een merkteken in was, bijvoorbeeld om te tonen van wie iets was", "Men betaalde ermee op de markt, net als met een munt", "Men schreef een naam op de buitenkant van een brief", "Men legde een steen op een document zodat het niet wegwaaide"],
            correct: "Men drukte een merkteken in was, bijvoorbeeld om te tonen van wie iets was",
            bijbelplaats: "Efeziërs 1:13"
        },
        {
            vraag: "In Efeziërs 2:10 schrijft Paulus dat wij Gods maaksel zijn. Welk Nederlands woord komt van dezelfde Griekse stam als het woord dat hij gebruikt?",
            antwoorden: ["Poëzie", "Politiek", "Pedagoog", "Paleis"],
            correct: "Poëzie",
            bijbelplaats: "Efeziërs 2:10",
            uitleg: "Paulus gebruikt het woord poiēma, \"iets wat gemaakt is\". Het komt van hetzelfde werkwoord als poiēsis, waar ons woord \"poëzie\" vandaan komt. Je kunt dus beeldend zeggen: wij zijn Gods kunstwerk. \"Politiek\" en \"pedagoog\" komen ook uit het Grieks, maar van andere woorden."
        }
    ]
};

// =========================================================================
// Filippenzen — vragenpool (45 vragen: beginner 17, advanced 14, expert 14)
// Formaat gelijk aan de andere boeken: vragenData["Filippenzen"] met drie
// niveaus (beginner / advanced / expert). Per vraag: vraag, antwoorden[],
// correct (exact gelijk aan één antwoord) en bijbelplaats.
// Niveau-indeling zoals goedgekeurd door Roel.
// =========================================================================
vragenData["Filippenzen"] = {
    beginner: [
        {
            vraag: "Paulus geeft raad over waar je je gedachten mee vult. Waar moet je aan blijven denken?",
            antwoorden: ["Aan alles wat waar, mooi en goed is", "Alleen aan je eigen problemen", "Alleen aan wat er morgen gebeurt", "Aan alles wat je zelf nog graag wilt hebben"],
            correct: "Aan alles wat waar, mooi en goed is",
            bijbelplaats: "Filippenzen 4:8"
        },
        {
            vraag: "Wat voor soort tekst is Filippenzen?",
            antwoorden: ["Een brief", "Een lied", "Een evangelie", "Een gebed"],
            correct: "Een brief",
            bijbelplaats: "Filippenzen 1:1"
        },
        {
            vraag: "Paulus schrijft iets wat hij zo belangrijk vindt dat hij het meteen nog een keer zegt. Wat is dat?",
            antwoorden: ["Wees altijd blij in de Heer", "Vergeet nooit te bidden", "Wees niet bang voor de toekomst", "Deel alles wat je hebt met elkaar"],
            correct: "Wees altijd blij in de Heer",
            bijbelplaats: "Filippenzen 4:4",
            uitleg: "Paulus zit gevangen als hij dit schrijft. Toch loopt blijdschap als een rode draad door deze brief: de woorden blij en blijdschap komen er steeds in terug."
        },
        {
            vraag: "Twee vrouwen in Filippi hadden onenigheid. Wat vraagt Paulus hun?",
            antwoorden: ["Om het weer eens te worden", "Om de gemeente te verlaten", "Om voortaan niets meer tegen elkaar te zeggen", "Om te kiezen wie gelijk heeft"],
            correct: "Om het weer eens te worden",
            bijbelplaats: "Filippenzen 4:2"
        },
        {
            vraag: "Paulus zegt dat de gelovigen mogen schijnen \"als lichten\". Waar doen zij dat?",
            antwoorden: ["In de wereld om hen heen", "Alleen in de kerk", "Alleen thuis, bij hun eigen familie", "Alleen op zondag"],
            correct: "In de wereld om hen heen",
            bijbelplaats: "Filippenzen 2:15"
        },
        {
            vraag: "Wat wenst Paulus voor de gemeente in Filippi?",
            antwoorden: ["Dat ze eensgezind zijn", "Dat ieder zijn eigen weg gaat", "Dat ze de stad verlaten", "Dat ze stil blijven"],
            correct: "Dat ze eensgezind zijn",
            bijbelplaats: "Filippenzen 2:2"
        },
        {
            vraag: "Paulus schrijft hoe je naar een ander kunt kijken. Wat raadt hij aan?",
            antwoorden: ["De ander belangrijker vinden dan jezelf", "Jezelf altijd voorop zetten", "Vooral letten op de fouten van anderen", "Een ander zoveel mogelijk ontwijken"],
            correct: "De ander belangrijker vinden dan jezelf",
            bijbelplaats: "Filippenzen 2:3"
        },
        {
            vraag: "Wat belooft Paulus dat God zal doen voor de gelovigen?",
            antwoorden: ["Geven wat je echt nodig hebt", "Al je wensen vervullen", "Je voor alle problemen behoeden", "Je nooit laten werken"],
            correct: "Geven wat je echt nodig hebt",
            bijbelplaats: "Filippenzen 4:19"
        },
        {
            vraag: "Als je bidt in plaats van je zorgen te maken, wat waakt er dan over je hart en je gedachten?",
            antwoorden: ["De vrede van God", "Een sterke muur", "Goede vrienden", "Veel geluk"],
            correct: "De vrede van God",
            bijbelplaats: "Filippenzen 4:6-7 · Handelingen 16:12",
            uitleg: "Paulus gebruikt hier een woord uit het leger: de vrede van God houdt de wacht bij je hart, zoals soldaten een stad bewaken. In Filippi woonden veel oud-soldaten van het Romeinse leger, dus dat beeld kenden de lezers goed."
        },
        {
            vraag: "Paulus schrijft dat élke knie voor Jezus zal buigen. Op welke plaatsen gebeurt dat?",
            antwoorden: ["In de hemel, op de aarde én onder de aarde", "In Israël en Rome", "In alle grote steden van het Romeinse Rijk", "In Jeruzalem en Filippi"],
            correct: "In de hemel, op de aarde én onder de aarde",
            bijbelplaats: "Filippenzen 2:10"
        },
        {
            vraag: "Paulus schrijft dat hij met alles kan omgaan, of hij nu veel heeft of weinig, omdat iemand hem de kracht geeft. Wie geeft hem die kracht?",
            antwoorden: ["Christus", "Paulus zelf, met zijn eigen wilskracht", "Paulus' vrienden in Filippi", "De engelen"],
            correct: "Christus",
            bijbelplaats: "Filippenzen 4:12-13",
            uitleg: "Paulus zit gevangen als hij dit schrijft. Hij weet wat het is om honger te hebben, en ook wat het is om meer dan genoeg te hebben. Door Christus kan hij het allemaal aan en blijft hij tevreden. Het gaat dus niet om alles kunnen wat je wilt, maar om sterk blijven in alles wat er gebeurt."
        },
        {
            vraag: "Hoe wil Paulus dat de gelovigen bekendstaan bij alle mensen om hen heen?",
            antwoorden: ["Als vriendelijke mensen", "Als mensen die altijd gelijk willen hebben", "Als mensen die heel streng leven", "Als mensen die alles beter weten"],
            correct: "Als vriendelijke mensen",
            bijbelplaats: "Filippenzen 4:5"
        },
        {
            vraag: "Paulus schrijft over de medewerkers die hem geholpen hebben. Waar staan hun namen opgeschreven?",
            antwoorden: ["In het boek van het leven", "Op een gedenksteen in de tempel", "In de brief aan de Romeinen", "Op de poort van de stad"],
            correct: "In het boek van het leven",
            bijbelplaats: "Filippenzen 4:3 · Openbaring 3:5",
            uitleg: "Het boek van het leven is een beeld voor Gods lijst van iedereen die bij Hem hoort. Het komt ook voor in het boek Openbaring. Paulus zegt dus: deze mensen horen bij God."
        },
        {
            vraag: "Paulus vertelt waar hij voor bidt: hij hoopt dat één ding bij de gelovigen steeds groter wordt. Wat hoopt hij dat er groeit?",
            antwoorden: ["Hun liefde", "Hun moed", "Hun aantal", "Hun kracht"],
            correct: "Hun liefde",
            bijbelplaats: "Filippenzen 1:9"
        },
        {
            vraag: "Paulus schrijft een korte, bemoedigende zin over waar de Heer is. Wat schrijft hij?",
            antwoorden: ["De Heer is dichtbij", "De Heer is ver weg", "De Heer is alleen in de tempel", "De Heer woont in Jeruzalem"],
            correct: "De Heer is dichtbij",
            bijbelplaats: "Filippenzen 4:5"
        },
        {
            vraag: "Wat doet Paulus telkens als hij aan de gelovigen in Filippi denkt?",
            antwoorden: ["Hij dankt God voor hen", "Hij maakt zich zorgen om hen", "Hij wordt boos op hen", "Hij vergeet hen bijna"],
            correct: "Hij dankt God voor hen",
            bijbelplaats: "Filippenzen 1:3"
        },
        {
            vraag: "Paulus zegt dat de gelovigen dezelfde houding moeten hebben als iemand anders. Wie moeten zij als voorbeeld nemen?",
            antwoorden: ["Jezus Christus", "Koning David", "De profeet Mozes", "De engelen"],
            correct: "Jezus Christus",
            bijbelplaats: "Filippenzen 2:5"
        }
    ],
    advanced: [
        {
            vraag: "In welke situatie bevond Paulus zich toen hij de brief aan de Filippenzen schreef?",
            antwoorden: ["Hij zat gevangen", "Hij was op reis met een schip", "Hij werkte in de tempel", "Hij woonde rustig thuis"],
            correct: "Hij zat gevangen",
            bijbelplaats: "Filippenzen 1:13"
        },
        {
            vraag: "Paulus geeft een korte regel voor alles wat de gelovigen doen. Op welke manier moeten ze alles doen?",
            antwoorden: ["Zonder mopperen en ruzie", "Zonder op de anderen te wachten, zodat je als eerste klaar bent", "Zonder erover na te denken", "Zonder het aan iemand te vragen"],
            correct: "Zonder mopperen en ruzie",
            bijbelplaats: "Filippenzen 2:14 · Numeri 14:2, 27",
            uitleg: "Met het woord mopperen denkt Paulus terug aan het volk Israël in de woestijn. Dat mopperde steeds tegen Mozes en tegen God. Paulus wil dat de gelovigen het anders doen."
        },
        {
            vraag: "Paulus schrijft: maak je nergens zorgen over, maar vertel God in je gebed wat je nodig hebt. Wat moet je daar ook bij doen?",
            antwoorden: ["God danken", "Je gebed elke dag precies herhalen", "Eerst zelf alles proberen op te lossen", "Hardop bidden, zodat iedereen het hoort"],
            correct: "God danken",
            bijbelplaats: "Filippenzen 4:6"
        },
        {
            vraag: "In een beroemd lied schrijft Paulus dat Jezus Zichzelf vernederde. Welke gestalte nam Jezus aan?",
            antwoorden: ["Die van een dienaar", "Die van een koning", "Die van een rijke heerser", "Die van een legeraanvoerder"],
            correct: "Die van een dienaar",
            bijbelplaats: "Filippenzen 2:7",
            uitleg: "Filippenzen 2:6-11 wordt vaak een lied genoemd. De regels lopen ritmisch, en het lijkt erop dat Paulus hier iets aanhaalt wat de eerste christenen al samen zongen of opzegden. Het gaat eerst omlaag: Jezus laat Zijn hoge plaats los, wordt mens en kiest de laagste plek van allemaal. Daarna keert het om, en juist daarom geeft God Hem de hoogste naam."
        },
        {
            vraag: "Paulus stuurt iemand terug naar Filippi die bijna was gestorven toen hij Paulus kwam helpen. Wie was dat?",
            antwoorden: ["Epafroditus", "Timoteüs", "Silas", "Lucas"],
            correct: "Epafroditus",
            bijbelplaats: "Filippenzen 2:19-30",
            uitleg: "Epafroditus had namens de gelovigen in Filippi een gift naar Paulus gebracht. Daarna werd hij zo ziek dat hij bijna stierf. Paulus stuurt hem terug en vraagt de Filippenzen om hem met blijdschap te ontvangen. Timoteüs wil Paulus pas later sturen."
        },
        {
            vraag: "Paulus schrijft dat hij een geheim heeft geleerd voor tijden waarin hij veel heeft en tijden waarin hij weinig heeft. Wat is dat geheim?",
            antwoorden: ["Tevreden zijn in elke situatie", "Altijd meer willen hebben", "Alleen blij zijn als hij rijk is", "Nooit iemand om hulp vragen"],
            correct: "Tevreden zijn in elke situatie",
            bijbelplaats: "Filippenzen 4:11-12"
        },
        {
            vraag: "Paulus zegt dat alles wat hij vroeger belangrijk vond, nu niets meer waard is. Waarom denkt hij daar zo over?",
            antwoorden: ["Omdat het kennen van Christus het allerkostbaarst is", "Omdat hij liever arm en onbekend wilde leven", "Omdat hij oud is geworden", "Omdat anderen het hem afpakten"],
            correct: "Omdat het kennen van Christus het allerkostbaarst is",
            bijbelplaats: "Filippenzen 3:8"
        },
        {
            vraag: "Paulus schrijft dat gelovigen een ander burgerschap hebben dan alleen dat van het land waarin ze wonen. Waar is hun burgerschap?",
            antwoorden: ["In de hemel", "In Rome", "In Jeruzalem", "In Filippi"],
            correct: "In de hemel",
            bijbelplaats: "Filippenzen 3:20"
        },
        {
            vraag: "De Filippenzen hadden Paulus geld en andere hulp gestuurd. Waarmee vergelijkt hij hun gift?",
            antwoorden: ["Met een offer met een heerlijke geur, waar God blij mee is", "Met loon dat hij voor zijn werk verdiend had", "Met een lening die hij later zou terugbetalen", "Met een cadeau voor zijn verjaardag"],
            correct: "Met een offer met een heerlijke geur, waar God blij mee is",
            bijbelplaats: "Filippenzen 4:18",
            uitleg: "Paulus bedankt de Filippenzen hartelijk. Maar hij zegt ook: jullie gift is niet alleen voor mij. Het is ook een geschenk aan God."
        },
        {
            vraag: "Paulus is ervan overtuigd dat God iets zal afmaken bij de gelovigen in Filippi. Wat zal God afmaken?",
            antwoorden: ["Het goede werk dat Hij in hen begon", "De bouw van de tempel", "Het werk dat zij zelf begonnen waren", "De brief die Paulus aan het schrijven was"],
            correct: "Het goede werk dat Hij in hen begon",
            bijbelplaats: "Filippenzen 1:6"
        },
        {
            vraag: "Toen Paulus in de gevangenis zat, gebeurde er iets onverwachts met het goede nieuws. Wat gebeurde er?",
            antwoorden: ["Het werd juist méér bekend", "Het werd verboden", "Niemand hoorde er nog van", "Paulus moest ermee stoppen"],
            correct: "Het werd juist méér bekend",
            bijbelplaats: "Filippenzen 1:12"
        },
        {
            vraag: "Paulus schrijft dat God Jezus iets gaf wat boven alles uitgaat. Wat gaf God Hem?",
            antwoorden: ["De hoogste naam, boven alle namen", "Een groot landgoed in Galilea", "Een schatkist vol goud en zilver", "Een prachtig paleis in Jeruzalem"],
            correct: "De hoogste naam, boven alle namen",
            bijbelplaats: "Filippenzen 2:9",
            uitleg: "Deze regel komt uit hetzelfde lied over Jezus (Filippenzen 2:6-11), en wel uit het punt waar het omslaat. Eerst gaat het helemaal omlaag, tot de dood toe; dan geeft God Hem de naam die boven alle namen staat. Een naam is in de Bijbel meer dan een woord waarmee je iemand roept — hij zegt wie iemand is en hoeveel gezag hij heeft."
        },
        {
            vraag: "Paulus vertelt over zijn leven vóór hij Jezus volgde. Tot welke Joodse groep hoorde hij?",
            antwoorden: ["De farizeeën", "De sadduceeën", "De herodianen", "De essenen"],
            correct: "De farizeeën",
            bijbelplaats: "Filippenzen 3:5"
        },
        {
            vraag: "Paulus vergelijkt het geloof met hardlopen. Wat doet hij volgens eigen zeggen?",
            antwoorden: ["Hij strekt zich uit naar wat vóór hem ligt", "Hij kijkt steeds achterom", "Hij loopt rustig in plaats van te rennen", "Hij rust halverwege uit"],
            correct: "Hij strekt zich uit naar wat vóór hem ligt",
            bijbelplaats: "Filippenzen 3:13-14"
        }
    ],
    expert: [
        {
            vraag: "In welk land liggen de resten van de stad Filippi tegenwoordig?",
            antwoorden: ["Griekenland", "Italië", "Turkije", "Israël"],
            correct: "Griekenland",
            bijbelplaats: "Handelingen 16:12-15",
            uitleg: "Filippi lag in Macedonië, in het noorden van het huidige Griekenland. Het was de eerste stad in Europa waar Paulus over Jezus vertelde. De resten van de stad zijn opgegraven, en je kunt er nog steeds rondlopen."
        },
        {
            vraag: "Paulus schrijft over zijn eigen leven: voor hem is leven Christus. En wat is sterven dan voor hem?",
            antwoorden: ["Winst", "Verlies", "Iets om bang voor te zijn", "Het einde"],
            correct: "Winst",
            bijbelplaats: "Filippenzen 1:21"
        },
        {
            vraag: "Paulus schrijft dat uiteindelijk iedereen iets zal doen. Wat zal iedereen doen?",
            antwoorden: ["Knielen en belijden dat Jezus Heer is", "Vluchten en zich ergens gaan verbergen", "Zwijgen van angst", "Een offer brengen"],
            correct: "Knielen en belijden dat Jezus Heer is",
            bijbelplaats: "Filippenzen 2:10-11"
        },
        {
            vraag: "Paulus twijfelt tussen twee dingen die allebei goed zijn. Tussen welke twee dingen twijfelt hij?",
            antwoorden: ["Blijven leven om te helpen, of bij Christus zijn", "Naar Rome of naar Jeruzalem", "De gemeente bezoeken of in de gevangenis blijven", "Werken of rusten"],
            correct: "Blijven leven om te helpen, of bij Christus zijn",
            bijbelplaats: "Filippenzen 1:23-24"
        },
        {
            vraag: "Wie noemt Paulus aan het begin van de brief aan de Filippenzen als medeafzender?",
            antwoorden: ["Timoteüs", "Petrus", "Lucas", "Marcus"],
            correct: "Timoteüs",
            bijbelplaats: "Filippenzen 1:1"
        },
        {
            vraag: "Paulus weet niet of hij de Filippenzen weer zal zien. Hoe wil hij dat zij samen blijven staan?",
            antwoorden: ["Eensgezind, strijdend voor het geloof in het evangelie", "Ieder voor zichzelf, zodat er geen ruzie ontstaat", "Vooral bezig met hun goede naam in de stad", "Zo onopvallend mogelijk, zodat niemand hen lastigvalt"],
            correct: "Eensgezind, strijdend voor het geloof in het evangelie",
            bijbelplaats: "Filippenzen 1:27"
        },
        {
            vraag: "Paulus vraagt Euodia en Syntyche, twee vrouwen in Filippi die onenigheid hadden, om weer eensgezind te zijn. Maar hij schrijft ook iets moois over hen. Wat schrijft hij over deze twee vrouwen?",
            antwoorden: ["Dat ze samen met hem gestreden hebben voor het goede nieuws", "Dat ze de rijkste vrouwen van Filippi waren", "Dat ze in hun eentje de hele gemeente in Filippi hadden gesticht", "Dat ze allebei door Lydia waren opgevoed"],
            correct: "Dat ze samen met hem gestreden hebben voor het goede nieuws",
            bijbelplaats: "Filippenzen 4:3"
        },
        {
            vraag: "Paulus zegt dat alles wat hij vroeger belangrijk vond nu \"verlies\" is. Waarmee vergelijkt hij die oude dingen zelfs?",
            antwoorden: ["Met afval", "Met stof", "Met rook", "Met zand"],
            correct: "Met afval",
            bijbelplaats: "Filippenzen 3:8",
            uitleg: "Paulus kiest hier een heel grof woord: iets wat je weggooit en nooit meer terug wilt hebben. In sommige bijbels staat zelfs \"drek\". Zo laat hij zien hoeveel meer Christus kennen voor hem waard is."
        },
        {
            vraag: "Paulus schrijft dat zijn gevangenschap juist hielp om het goede nieuws bekend te maken. Bij wie was inmiddels bekend dat hij vanwege Christus gevangen zat?",
            antwoorden: ["Bij iedereen in het Romeinse hoofdkwartier en bij alle anderen", "Alleen bij zijn medegevangenen", "Alleen bij de leiders van de gemeente in Filippi", "Bij bijna niemand, omdat hij volledig afgezonderd zat"],
            correct: "Bij iedereen in het Romeinse hoofdkwartier en bij alle anderen",
            bijbelplaats: "Filippenzen 1:13"
        },
        {
            vraag: "Hoe noemt Paulus de Filippenzen liefkozend, als beeld van hoe trots en blij hij met hen is?",
            antwoorden: ["Als zijn blijdschap en erekrans", "Als zijn leerlingen", "Als zijn allerkostbaarste bezit op deze aarde", "Als zijn schapen"],
            correct: "Als zijn blijdschap en erekrans",
            bijbelplaats: "Filippenzen 4:1"
        },
        {
            vraag: "Paulus roept de Filippenzen op te werken aan hun eigen redding. Wat zegt hij daar in dezelfde zin bij?",
            antwoorden: ["Dat God zelf in hen werkt, zowel het willen als het doen", "Dat zij het helemaal alleen moeten opknappen", "Dat de leiders van de gemeente hen zullen aansturen", "Dat het pas telt als zij het volmaakt doen"],
            correct: "Dat God zelf in hen werkt, zowel het willen als het doen",
            bijbelplaats: "Filippenzen 2:12-13"
        },
        {
            vraag: "Paulus schrijft dat hij \"uitgegoten wordt als een plengoffer\". Wat was een plengoffer?",
            antwoorden: ["Wijn die bij een offer werd uitgegoten", "Olie waarmee de priester het altaar insmeerde", "Water dat men over de handen goot", "Meel dat men op het altaarvuur strooide"],
            correct: "Wijn die bij een offer werd uitgegoten",
            bijbelplaats: "Filippenzen 2:17 · Numeri 15:5",
            uitleg: "Een plengoffer was een offer van vloeistof, meestal wijn. De priester goot die uit bij het altaar of over een ander offer heen. Anders dan bij brood of vlees at niemand er iets van: de wijn liep weg en was op. Zulke offers kende men in de tempel in Jeruzalem, en Grieken en Romeinen deden het ook. Paulus zit gevangen als hij dit schrijft en weet niet of hij levend vrijkomt. Met dat beeld zegt hij: ik geef mezelf helemaal weg, voor God en voor jullie geloof, en ik houd niets voor mezelf achter."
        },
        {
            vraag: "Filippi was een Romeinse kolonie: veel inwoners hadden het Romeinse burgerrecht, terwijl de stad Rome honderden kilometers verderop lag. Met dat beeld schrijft Paulus dat ons burgerschap in de hemel is. Wat wil hij daarmee zeggen?",
            antwoorden: ["Je hoort ergens thuis waar je nog niet woont, en dat bepaalt hoe je hier leeft", "Je moet zo snel mogelijk verhuizen naar de plek waar je thuishoort", "Je hoeft je niets aan te trekken van de stad waarin je woont", "Je bent pas echt burger als je die reis zelf hebt gemaakt"],
            correct: "Je hoort ergens thuis waar je nog niet woont, en dat bepaalt hoe je hier leeft",
            bijbelplaats: "Filippenzen 3:20 · Handelingen 16:12, 21",
            uitleg: "Het Griekse woord politeuma betekent \"burgerschap\". Filippi hoorde bij Rome, ook al lag Rome ver weg: de stad had Romeinse wetten en een Romeins bestuur. In Handelingen 16:21 noemen sommige inwoners zich trots \"Romeinen\". Paulus zegt dat christenen net zo bij de hemel horen, ook al wonen ze op aarde."
        },
        {
            vraag: "Paulus vergelijkt het geloof met een hardloopwedstrijd en spreekt over de prijs. Wat kreeg de winnaar bij de grote wedstrijden in die tijd?",
            antwoorden: ["Een krans van gevlochten bladeren", "Een gouden beker gevuld met wijn", "Een zilveren munt uit de stadskas", "Een nieuw stel kleren van de stadsbestuurders"],
            correct: "Een krans van gevlochten bladeren",
            bijbelplaats: "Filippenzen 3:14 · 1 Korintiërs 9:25",
            uitleg: "Bij de grote wedstrijden in die tijd, zoals de Spelen in Olympia, kreeg de winnaar geen beker of geld, maar een krans van bladeren, bijvoorbeeld van olijftakken. Zo'n krans verwelkte snel. Paulus schrijft dat wij een prijs krijgen die nooit vergaat."
        }
    ]
};

// =========================================================================
// 1 & 2 Tessalonicenzen — vragenpool (46 vragen: beginner 15, advanced 16,
// expert 15). Gebundeld boek: één quiz, één trofee (trofee_tessalonicenzen).
// vragenData["1 & 2 Tessalonicenzen"] met drie niveaus (beginner/advanced/
// expert). Per vraag: vraag, antwoorden[], correct (exact gelijk aan één
// antwoord), bijbelplaats. Niveau-indeling zoals goedgekeurd door Roel.
// =========================================================================
vragenData["1 & 2 Tessalonicenzen"] = {
    beginner: [
        {
            vraag: "Aan welke gemeente schreef Paulus deze twee brieven?",
            antwoorden: ["De gemeente in Tessalonica", "De gemeente in Filippi", "De gemeente in Korinte", "De gemeente in Berea"],
            correct: "De gemeente in Tessalonica",
            bijbelplaats: "1 Tessalonicenzen 1:1 · 2 Tessalonicenzen 1:1",
            kist: false
        },
        {
            vraag: "Paulus geeft een heel korte opdracht over bidden. Wat schrijft hij?",
            antwoorden: ["Bid zonder ophouden", "Bid elke ochtend en elke avond", "Bid drie keer per dag", "Bid zo vaak als je eraan denkt"],
            correct: "Bid zonder ophouden",
            bijbelplaats: "1 Tessalonicenzen 5:17"
        },
        {
            vraag: "Welke drie personen worden aan het begin van de brieven aan de Tessalonicenzen als afzenders genoemd?",
            antwoorden: ["Paulus, Silvanus en Timoteüs", "Paulus, Petrus en Johannes", "Paulus, Barnabas en Marcus", "Paulus, Lucas en Titus"],
            correct: "Paulus, Silvanus en Timoteüs",
            bijbelplaats: "1 Tessalonicenzen 1:1 · 2 Tessalonicenzen 1:1 · Handelingen 17:4",
            uitleg: "Silvanus is dezelfde als Silas uit het boek Handelingen: het zijn twee vormen van dezelfde naam. Hij was samen met Paulus in Tessalonica toen daar de eerste mensen in Jezus gingen geloven."
        },
        {
            vraag: "Wat voor soort teksten zijn 1 en 2 Tessalonicenzen?",
            antwoorden: ["Brieven", "Liederen", "Evangeliën", "Gebeden"],
            correct: "Brieven",
            bijbelplaats: "1 Tessalonicenzen 1:1"
        },
        {
            vraag: "Paulus geeft in één kort zinnetje aan hoe de gelovigen mogen zijn. Wat schrijft hij?",
            antwoorden: ["Wees altijd verheugd", "Wees altijd stil", "Wees altijd voorzichtig", "Wees altijd streng"],
            correct: "Wees altijd verheugd",
            bijbelplaats: "1 Tessalonicenzen 5:16"
        },
        {
            vraag: "Paulus schrijft hoe de gelovigen met elkaar om moeten gaan. Wat vraagt hij?",
            antwoorden: ["Elkaar bemoedigen en opbouwen", "Elkaar met rust laten", "Elkaar streng straffen", "Elkaar ontwijken"],
            correct: "Elkaar bemoedigen en opbouwen",
            bijbelplaats: "1 Tessalonicenzen 5:11"
        },
        {
            vraag: "In de tweede brief vraagt Paulus de Tessalonicenzen ergens voor te bidden. Waarvoor moeten zij bidden?",
            antwoorden: ["Dat het woord van de Heer zich snel verspreidt", "Dat ze met rust gelaten worden", "Dat Paulus snel weer een nieuwe brief kan schrijven", "Dat Paulus veel geld krijgt voor zijn werk"],
            correct: "Dat het woord van de Heer zich snel verspreidt",
            bijbelplaats: "2 Tessalonicenzen 3:1"
        },
        {
            vraag: "Wat wenst Paulus de Tessalonicenzen toe aan het begin van zijn brieven?",
            antwoorden: ["Genade en vrede", "Geluk en gezondheid", "Moed en geduld", "Rust en stilte"],
            correct: "Genade en vrede",
            bijbelplaats: "1 Tessalonicenzen 1:1 · 2 Tessalonicenzen 1:2"
        },
        {
            vraag: "Hoe spreekt Paulus de gelovigen telkens liefdevol aan?",
            antwoorden: ["Als broeders en zusters", "Als leerlingen", "Als dienaren", "Als gasten"],
            correct: "Als broeders en zusters",
            bijbelplaats: "1 Tessalonicenzen 1:4"
        },
        {
            vraag: "Paulus zegt: leef rustig en doe je eigen werk. Hoe moeten de gelovigen zelf voor hun levensonderhoud zorgen?",
            antwoorden: ["Door met hun eigen handen te werken", "Door te bedelen", "Door geld te lenen", "Door niets te doen"],
            correct: "Door met hun eigen handen te werken",
            bijbelplaats: "1 Tessalonicenzen 4:11"
        },
        {
            vraag: "Paulus zegt dat de gelovigen bij het licht horen, niet bij de nacht. Hoe moeten ze daarom zijn?",
            antwoorden: ["Wakker en helder van geest", "Lekker lui zijn en veel slapen", "Bang voor alles wat er nog komen gaat", "Zo stil mogelijk, zodat niemand hen opmerkt"],
            correct: "Wakker en helder van geest",
            bijbelplaats: "1 Tessalonicenzen 5:6"
        },
        {
            vraag: "Paulus schrijft dat gelovigen die gestorven zijn, niet voor altijd weg zijn. Wat gebeurt er met hen wanneer Jezus terugkomt?",
            antwoorden: ["Ze zullen weer opstaan en leven", "Ze blijven voor altijd slapen", "Ze worden engelen in de hemel", "Er gebeurt verder niets"],
            correct: "Ze zullen weer opstaan en leven",
            bijbelplaats: "1 Tessalonicenzen 4:14-16"
        },
        {
            vraag: "Paulus schrijft dat hij de Tessalonicenzen over één ding niet hoeft te schrijven, omdat God het hun zelf al heeft geleerd. Wat is dat?",
            antwoorden: ["Elkaar liefhebben", "Bidden", "Zingen voor God", "Lezen en schrijven"],
            correct: "Elkaar liefhebben",
            bijbelplaats: "1 Tessalonicenzen 4:9"
        },
        {
            vraag: "Aan het slot van zijn tweede brief spreekt Paulus een zegen uit over de Tessalonicenzen. Hoe noemt hij de Heer daarbij?",
            antwoorden: ["De Heer van de vrede", "De Heer van de stad", "De Heer van de tempel", "De Heer van de markt"],
            correct: "De Heer van de vrede",
            bijbelplaats: "2 Tessalonicenzen 3:16"
        },
        {
            vraag: "Paulus vraagt de gelovigen stevig vast te houden aan wat ze geleerd hebben. Van wie hadden ze dat onderwijs gekregen?",
            antwoorden: ["Van Paulus en zijn medewerkers", "Van de Romeinse bestuurders", "Van hun oude leraren", "Van de priesters in Jeruzalem"],
            correct: "Van Paulus en zijn medewerkers",
            bijbelplaats: "2 Tessalonicenzen 2:15"
        }
    ],
    advanced: [
        {
            vraag: "Wat doet Paulus telkens wanneer hij aan de Tessalonicenzen denkt en voor hen bidt?",
            antwoorden: ["Hij dankt God voor hen", "Hij waarschuwt God voor hen", "Hij klaagt over hen", "Hij vraagt waarom ze hem niet schrijven"],
            correct: "Hij dankt God voor hen",
            bijbelplaats: "1 Tessalonicenzen 1:2"
        },
        {
            vraag: "In zijn tweede brief aan de Tessalonicenzen schrijft Paulus dat de gelovigen zich niet in de war moeten laten brengen. Wat dachten sommigen van hen?",
            antwoorden: ["Dat de dag van de Heer al gekomen was", "Dat Paulus gestorven was", "Dat Jezus nooit zou terugkomen", "Dat ze allemaal naar Jeruzalem moesten verhuizen"],
            correct: "Dat de dag van de Heer al gekomen was",
            bijbelplaats: "2 Tessalonicenzen 2:1-2; 3:17",
            uitleg: "Paulus schrijft dat ze zich niet van streek moeten laten maken, ook niet door een brief die van hem lijkt te komen. Aan het eind van deze brief schrijft hij de groet met zijn eigen hand. Zo kunnen ze zien welke brief echt van hem is."
        },
        {
            vraag: "Paulus schrijft wat de gelovigen moeten blijven doen, wat er ook gebeurt. Wat is dat?",
            antwoorden: ["God blijven danken", "Flink en dapper blijven", "Zelf een oplossing bedenken", "Anderen om raad vragen"],
            correct: "God blijven danken",
            bijbelplaats: "1 Tessalonicenzen 5:18"
        },
        {
            vraag: "Paulus schrijft dat het geloof van de Tessalonicenzen overal bekend was geworden. Waar noemt hij hun geloof eerst als voorbeeld?",
            antwoorden: ["In Macedonië en Achaje, en zelfs daarbuiten", "In Galatië en Frygië, en zelfs daarbuiten", "In Syrië en Cilicië, en zelfs daarbuiten", "In Egypte en Arabië, en zelfs daarbuiten"],
            correct: "In Macedonië en Achaje, en zelfs daarbuiten",
            bijbelplaats: "1 Tessalonicenzen 1:7-8",
            uitleg: "Macedonië en Achaje waren twee provincies van het Romeinse Rijk. Samen besloegen ze een groot deel van het huidige Griekenland. Tessalonica en Filippi lagen in Macedonië, Athene en Korinte in Achaje. Alle vier liggen nu in Griekenland."
        },
        {
            vraag: "Paulus geeft een stevige regel over werken die hij zelf een gebod noemt. Wat zegt hij over wie niet wíl werken?",
            antwoorden: ["Die zal ook niet eten", "Die moet uit de gemeente gezet worden", "Die moet het dubbel goedmaken", "Die moet door de anderen onderhouden worden"],
            correct: "Die zal ook niet eten",
            bijbelplaats: "2 Tessalonicenzen 3:10"
        },
        {
            vraag: "Vlak vóór Paulus naar Tessalonica kwam, was hij in een andere stad slecht behandeld en gevangengezet. In welke stad was dat?",
            antwoorden: ["Filippi", "Rome", "Athene", "Korinte"],
            correct: "Filippi",
            bijbelplaats: "1 Tessalonicenzen 2:2 · Handelingen 16:22-24"
        },
        {
            vraag: "Paulus schrijft: zorg dat niemand kwaad met kwaad vergeldt. Wat moeten de gelovigen in plaats daarvan doen?",
            antwoorden: ["Altijd het goede doen, voor elkaar en voor iedereen", "Het loslaten en er niet meer aan denken", "Wachten tot de ander eerst iets goeds doet", "Uit de buurt blijven van wie kwaad doet"],
            correct: "Altijd het goede doen, voor elkaar en voor iedereen",
            bijbelplaats: "1 Tessalonicenzen 5:15"
        },
        {
            vraag: "Paulus schrijft wat de gelovigen moeten doen voordat ze iets aannemen. Wat is dat?",
            antwoorden: ["Alles onderzoeken en het goede vasthouden", "Alles meteen geloven wat iemand vertelt", "Alles wat nieuw of vreemd is meteen verwerpen", "Alles vergeten wat ze gehoord hebben"],
            correct: "Alles onderzoeken en het goede vasthouden",
            bijbelplaats: "1 Tessalonicenzen 5:21"
        },
        {
            vraag: "Paulus wil niet dat de gelovigen verdrietig zijn over gestorvenen zoals mensen \"zonder hoop\". Welke hoop geeft hij hun?",
            antwoorden: ["Dat de gestorven gelovigen zullen opstaan en samen met de anderen bij de Heer zullen zijn", "Dat de tijd alle verdriet vanzelf wegneemt", "Dat gestorven mensen sterren aan de hemel worden", "Dat ze hen nooit meer zullen missen"],
            correct: "Dat de gestorven gelovigen zullen opstaan en samen met de anderen bij de Heer zullen zijn",
            bijbelplaats: "1 Tessalonicenzen 4:13-17"
        },
        {
            vraag: "Wat lieten de Tessalonicenzen achter toen zij zich tot God keerden?",
            antwoorden: ["De afgoden, om de levende God te dienen", "De tempel in Jeruzalem", "Hun familie en hun geboortestad", "Hun werk op de markt"],
            correct: "De afgoden, om de levende God te dienen",
            bijbelplaats: "1 Tessalonicenzen 1:9"
        },
        {
            vraag: "In welk land ligt de stad Tessalonica tegenwoordig?",
            antwoorden: ["Griekenland", "Italië", "Turkije", "Israël"],
            correct: "Griekenland",
            bijbelplaats: "Handelingen 17:1",
            uitleg: "Tessalonica heet nu Thessaloniki. Anders dan Filippi is het nog steeds een levende stad: na Athene de grootste stad van Griekenland."
        },
        {
            vraag: "Paulus schrijft wat de gelovigen moeten blijven doen, ook als ze het moeilijk hebben. Wat is dat?",
            antwoorden: ["Niet moe worden om goed te doen", "Even pauze nemen tot het makkelijker wordt", "Alleen goed doen voor wie het verdient", "Wachten tot iemand anders begint"],
            correct: "Niet moe worden om goed te doen",
            bijbelplaats: "2 Tessalonicenzen 3:13"
        },
        {
            vraag: "Paulus schrijft dat bij de komst van Jezus de gelovigen die dan nog leven, \"opgenomen\" worden. Waarheen gaan zij dan?",
            antwoorden: ["De wolken in, de Heer tegemoet", "Naar de tempel in Jeruzalem", "Naar de allerhoogste top van de heilige berg Sion", "Naar de haven van Tessalonica"],
            correct: "De wolken in, de Heer tegemoet",
            bijbelplaats: "1 Tessalonicenzen 4:17"
        },
        {
            vraag: "Paulus schrijft dat hij dag en nacht werkte toen hij bij de Tessalonicenzen was. Waarom deed hij dat?",
            antwoorden: ["Om niemand tot last te zijn", "Omdat hij liever werkte dan dat hij over Jezus vertelde", "Omdat het verboden was om geld aan te nemen", "Omdat hij 's nachts toch niet kon slapen"],
            correct: "Om niemand tot last te zijn",
            bijbelplaats: "1 Tessalonicenzen 2:9"
        },
        {
            vraag: "Paulus troost de gelovigen die vervolgd worden: God zal het rechtzetten. Wat belooft hij hun?",
            antwoorden: ["Rust en bevrijding van hun onderdrukking, wanneer Jezus verschijnt", "Een schip waarmee ze naar een ver land kunnen vluchten", "Een groot leger om zich mee te kunnen verdedigen", "Een zwaard om zelf wraak te nemen"],
            correct: "Rust en bevrijding van hun onderdrukking, wanneer Jezus verschijnt",
            bijbelplaats: "2 Tessalonicenzen 1:7"
        },
        {
            vraag: "Paulus schrijft: \"Doof de Geest niet uit.\" Aan wat voor beeld doet het woord \"uitdoven\" denken?",
            antwoorden: ["Aan een vuur of een lamp die brandt", "Aan een muur die omvalt", "Aan een schip dat zinkt", "Aan een boom die wordt omgehakt"],
            correct: "Aan een vuur of een lamp die brandt",
            bijbelplaats: "1 Tessalonicenzen 5:19-20",
            uitleg: "Het Griekse werkwoord betekent \"uitdoven\" of \"blussen\". Het werd gebruikt voor een vuur, maar ook voor een lamp die uitgaat, zoals bij de tien meisjes met hun lampen (Matteüs 25:8). In de Bijbel wordt de Geest vaker met vuur vergeleken — denk aan de vlammen op de Pinksterdag. Paulus waarschuwt de gelovigen dat ze het werk van de Geest niet mogen tegenhouden. Meteen daarna schrijft hij: veracht de profetieën niet."
        }
    ],
    expert: [
        {
            vraag: "Waarmee vergelijkt Paulus zijn zorg voor de Tessalonicenzen?",
            antwoorden: ["Met een moeder die haar kinderen koestert", "Met een herder bij zijn schapen", "Met een tuinman bij zijn planten", "Met een leraar bij zijn leerlingen"],
            correct: "Met een moeder die haar kinderen koestert",
            bijbelplaats: "1 Tessalonicenzen 2:7, 11",
            uitleg: "Paulus vergelijkt zich hier met een moeder die haar kinderen voedt en koestert. Een paar verzen verder vergelijkt hij zich ook met een vader, die zijn kinderen bemoedigt. Hij gebruikt dus allebei de beelden."
        },
        {
            vraag: "Paulus zegt dat de dag van de Heer komt als iets onverwachts. Waarmee vergelijkt hij dat?",
            antwoorden: ["Met een dief in de nacht", "Met een storm op zee", "Met een bazuin in de morgen", "Met een ster aan de hemel"],
            correct: "Met een dief in de nacht",
            bijbelplaats: "1 Tessalonicenzen 5:2 · Matteüs 24:43",
            uitleg: "Jezus gebruikte zelf hetzelfde beeld. Een dief laat niet van tevoren weten wanneer hij komt. Zo onverwacht komt ook de dag van de Heer."
        },
        {
            vraag: "Hoe noemt Paulus de Tessalonicenzen, als beeld van hoe trots hij op hen is bij de komst van Jezus?",
            antwoorden: ["Als zijn kroon om trots op te zijn", "Als zijn leerlingen", "Als zijn trouwste soldaten in de strijd", "Als zijn schapen"],
            correct: "Als zijn kroon om trots op te zijn",
            bijbelplaats: "1 Tessalonicenzen 2:19"
        },
        {
            vraag: "Paulus prijst de Tessalonicenzen om drie dingen die bij elkaar horen: hun geloof, hun liefde en nog iets. Wat is dat derde?",
            antwoorden: ["Hun hoop", "Hun wijsheid", "Hun kennis", "Hun eerlijkheid"],
            correct: "Hun hoop",
            bijbelplaats: "1 Tessalonicenzen 1:3 · 1 Korintiërs 13:13",
            uitleg: "Geloof, hoop en liefde horen bij elkaar. Paulus noemt ze ook samen in zijn beroemde stuk over de liefde, en daar zegt hij: de grootste is de liefde."
        },
        {
            vraag: "Toen Paulus niet zelf naar Tessalonica kon komen, stuurde hij iemand anders om de gelovigen daar te bemoedigen. Wie stuurde hij?",
            antwoorden: ["Timoteüs", "Lucas", "Marcus", "Demas"],
            correct: "Timoteüs",
            bijbelplaats: "1 Tessalonicenzen 3:2"
        },
        {
            vraag: "Paulus gebruikt op twee plekken het beeld van een borstpantser. In zijn brief aan de Efeziërs is dat \"gerechtigheid\". Welk beeld gebruikt hij hier, in 1 Tessalonicenzen?",
            antwoorden: ["Geloof en liefde", "Ook gerechtigheid", "Wijsheid en kennis", "Moed en kracht"],
            correct: "Geloof en liefde",
            bijbelplaats: "1 Tessalonicenzen 5:8 · Efeziërs 6:14"
        },
        {
            vraag: "Aan het eind van 2 Tessalonicenzen doet Paulus zelf iets met zijn eigen hand, als een soort handtekening. Wat doet hij?",
            antwoorden: ["Hij schrijft de groet eigenhandig", "Hij tekent een vis", "Hij drukt een zegel in was", "Hij schrijft in het Hebreeuws"],
            correct: "Hij schrijft de groet eigenhandig",
            bijbelplaats: "2 Tessalonicenzen 3:17"
        },
        {
            vraag: "Paulus beschrijft hoe de Heer zelf uit de hemel zal neerdalen. Welk geluid hoort daarbij?",
            antwoorden: ["Een bevel, de stem van een aartsengel en een trompet van God", "Het gezang van duizenden engelen", "Een donderslag uit een heldere hemel", "Het geluid van machtige watervallen en bruisende zeeën"],
            correct: "Een bevel, de stem van een aartsengel en een trompet van God",
            bijbelplaats: "1 Tessalonicenzen 4:16"
        },
        {
            vraag: "In 2 Tessalonicenzen waarschuwt Paulus dat er vóór de dag van de Heer eerst iemand verschijnt die zich tegen God verzet en zich boven alles verheft. Hoe noemt Paulus deze figuur?",
            antwoorden: ["De wetteloze mens", "De valse profeet", "De koning van het zuiden", "De engel van de afgrond"],
            correct: "De wetteloze mens",
            bijbelplaats: "2 Tessalonicenzen 2:3-4"
        },
        {
            vraag: "Paulus bemoedigt de gelovigen: de Heer is trouw. Wat zal de Heer voor hen doen?",
            antwoorden: ["Hij zal hen sterk maken en beschermen tegen de boze", "Hij zal hen meteen naar de hemel brengen", "Hij zal hun vijanden onmiddellijk straffen", "Hij zal hun een teken aan de hemel geven"],
            correct: "Hij zal hen sterk maken en beschermen tegen de boze",
            bijbelplaats: "2 Tessalonicenzen 3:3"
        },
        {
            vraag: "Paulus wilde graag terug naar Tessalonica, maar hij werd steeds tegengehouden. Wie of wat noemt hij daarvoor?",
            antwoorden: ["Gods tegenstander", "De Romeinse soldaten", "Een zware storm op zee", "Een ziekte waardoor hij niet kon reizen"],
            correct: "Gods tegenstander",
            bijbelplaats: "1 Tessalonicenzen 2:17-18 · 2 Tessalonicenzen 3:3 · Handelingen 17:5-10",
            uitleg: "Paulus noemt hier de satan. Dat woord betekent \"tegenstander\": iemand die het goede werk van God wil tegenhouden. Wat er precies gebeurde, schrijft Paulus niet, maar Handelingen vertelt dat hij in Tessalonica fel werd tegengewerkt en 's nachts de stad uit moest vluchten. Paulus weet ook: God is sterker. Hij schrijft dat de Heer trouw is en de gelovigen beschermt tegen de boze."
        },
        {
            vraag: "Voor de terugkomst van Jezus gebruikt Paulus het Griekse woord parousia, dat \"komst\" of \"aanwezigheid\" betekent. Voor welke bijzondere gebeurtenis kon dat woord ook gebruikt worden?",
            antwoorden: ["Voor het officiële bezoek van een koning of keizer aan een stad", "Voor de ondertekening van een vredesverdrag", "Voor de dag waarop een schip werd gebouwd", "Voor het begin van een sportwedstrijd"],
            correct: "Voor het officiële bezoek van een koning of keizer aan een stad",
            bijbelplaats: "1 Tessalonicenzen 2:19",
            uitleg: "Parousia betekent \"komst\" of \"aanwezigheid\". Het woord kon ook gebruikt worden voor het officiële bezoek van een koning of keizer aan een stad. Zo'n bezoek was een grote gebeurtenis: de stad maakte zich klaar om de belangrijke bezoeker feestelijk te ontvangen. Soms werden er zelfs speciale munten geslagen ter herinnering aan zo'n bezoek. Paulus gebruikt hetzelfde woord wanneer hij schrijft over de komst van Jezus."
        },
        {
            vraag: "Paulus schrijft: \"bemoedig de kleinmoedigen.\" Wat betekent dat Griekse woord letterlijk?",
            antwoorden: ["Mensen met een kleine ziel", "Mensen die weinig weten van de Bijbel", "Mensen die klein van gestalte zijn", "Mensen die pas kort geloven"],
            correct: "Mensen met een kleine ziel",
            bijbelplaats: "1 Tessalonicenzen 5:14",
            uitleg: "Het Griekse woord bestaat uit woorden voor \"klein/weinig\" en \"ziel\". Daarmee worden mensen bedoeld die de moed hebben verloren of het even niet meer zien zitten: een ziel die zich klein en moedeloos voelt. Paulus zegt niet dat je hen streng moet aanpakken, maar juist dat je hen moet bemoedigen."
        },
        {
            vraag: "Paulus schrijft aan de \"gemeente\" van Tessalonica; in andere vertalingen staat daar \"kerk\". Het Griekse woord ekklesia werd al eeuwen vóór het christendom gebruikt. Wat kon het in een Griekse stad betekenen?",
            antwoorden: ["De vergadering waarop de burgers samen beslisten", "De school waar de jongens van de stad les kregen", "Het bestuur dat door de keizer was aangesteld", "De tempel waar men de goden van de stad diende"],
            correct: "De vergadering waarop de burgers samen beslisten",
            bijbelplaats: "1 Tessalonicenzen 1:1",
            uitleg: "Ekklesia was al lang vóór het christendom een gewoon Grieks woord voor een vergadering. In Griekse steden kon het de bijeenkomst zijn waarin burgers over zaken van de stad beslisten. In de Griekse vertaling van het Oude Testament was het ook het woord voor de samenkomst van Gods volk. De eerste christenen gebruikten datzelfde woord voor hun eigen gemeenschap. Daarom kan het in Nederlandse bijbels worden vertaald met \"gemeente\" of \"kerk\"."
        },
        {
            vraag: "Paulus waarschuwt voor mensen die \"ongeregeld\" leven. Welk beeld past bij het Griekse woord dat hij gebruikt?",
            antwoorden: ["Een soldaat die uit het gelid loopt", "Een rechter die zijn hamer kwijt is", "Een schip dat zijn anker laat vallen", "Een boer die zijn akker omploegt"],
            correct: "Een soldaat die uit het gelid loopt",
            bijbelplaats: "2 Tessalonicenzen 3:6, 11",
            uitleg: "Het Griekse woord betekent \"wanordelijk\", \"uit de rij\". Het hoort bij een woord dat ook gebruikt werd voor de opstelling van soldaten: wie uit het gelid stapte, bracht de hele linie in gevaar. Paulus gebruikt het voor mensen die niet wilden werken en zich met andermans zaken bemoeiden, zodat de anderen hun last moesten dragen. Het gaat dus niet om mensen die niet kúnnen werken."
        }
    ]
};

// =========================================================================
// Timoteüs & Titus — vragenpool (47 vragen: beginner 15, advanced 15,
// expert 17). Gebundeld boek: 1 & 2 Timoteüs + Titus, één quiz, één trofee
// (trofee_timoteus_titus). vragenData["Timoteüs & Titus"] met drie niveaus
// (beginner/advanced/expert). Per vraag: vraag, antwoorden[], correct (exact
// gelijk aan één antwoord), bijbelplaats. Neutraal taalgebruik (geen
// "voorganger"; "gemeente" = plaatselijke groep, "leider"/"medewerker"
// waar mogelijk). Niveau-indeling zoals goedgekeurd door Roel.
// =========================================================================
vragenData["Timoteüs & Titus"] = {
    beginner: [
        {
            vraag: "Van wie had Timoteüs zijn geloof meegekregen?",
            antwoorden: ["Van zijn grootmoeder en zijn moeder", "Van zijn vader en zijn grootvader", "Van de priesters in de tempel", "Van een verhalenverteller op de markt"],
            correct: "Van zijn grootmoeder en zijn moeder",
            bijbelplaats: "2 Timoteüs 1:5 · Handelingen 16:1",
            uitleg: "Paulus noemt ze bij naam: grootmoeder Loïs en moeder Eunike. Handelingen vertelt dat de moeder van Timoteüs een Joodse vrouw was die in Jezus geloofde, en zijn vader een Griek. Zo kreeg Timoteüs het geloof thuis mee."
        },
        {
            vraag: "Wat schrijft 2 Timoteüs over de Schrift?",
            antwoorden: ["Ze is door God geïnspireerd en nuttig om van te leren", "Ze is door wijze mensen bedacht en mooi om te lezen", "Ze is door engelen geschreven en moeilijk te snappen", "Ze is door koningen bewaard en alleen voor priesters"],
            correct: "Ze is door God geïnspireerd en nuttig om van te leren",
            bijbelplaats: "2 Timoteüs 3:15-16",
            uitleg: "Het woord dat hier met \"geïnspireerd\" vertaald wordt, betekent letterlijk: door God ingeademd. Paulus bedoelt hier de heilige boeken die Timoteüs al van kinds af aan kende, wat wij nu het Oude Testament noemen."
        },
        {
            vraag: "Welke naam staat aan het begin van 1 en 2 Timoteüs en Titus als afzender?",
            antwoorden: ["Paulus", "Petrus", "Johannes", "Jakobus"],
            correct: "Paulus",
            bijbelplaats: "1 Timoteüs 1:1 · 2 Timoteüs 1:1 · Titus 1:1"
        },
        {
            vraag: "Wat voor soort teksten zijn 1 en 2 Timoteüs en Titus?",
            antwoorden: ["Brieven", "Liederen", "Evangeliën", "Gebeden"],
            correct: "Brieven",
            bijbelplaats: "1 Timoteüs 1:1"
        },
        {
            vraag: "Paulus schrijft voor wie de gelovigen moeten bidden. Voor wie is dat?",
            antwoorden: ["Voor alle mensen", "Alleen voor vrienden", "Alleen voor gelovigen", "Alleen voor de koning"],
            correct: "Voor alle mensen",
            bijbelplaats: "1 Timoteüs 2:1-2",
            uitleg: "Paulus noemt er zelfs de koningen en machthebbers bij, ook al waren die lang niet altijd vriendelijk voor de christenen."
        },
        {
            vraag: "Paulus schrijft wat de gelovigen volop moeten blijven doen. Wat is dat?",
            antwoorden: ["Zich erop toeleggen het goede te doen", "Veel kennis verzamelen", "Grote feesten organiseren", "De wet uit hun hoofd leren"],
            correct: "Zich erop toeleggen het goede te doen",
            bijbelplaats: "Titus 3:8"
        },
        {
            vraag: "Paulus zegt dat er één God is en één \"middelaar\" tussen God en mensen. Wie is die middelaar?",
            antwoorden: ["Jezus Christus", "Mozes", "Abraham", "De hogepriester in de tempel"],
            correct: "Jezus Christus",
            bijbelplaats: "1 Timoteüs 2:5"
        },
        {
            vraag: "Paulus vraagt of Marcus naar hem toe gebracht kan worden. Waarom wil hij dat Marcus komt?",
            antwoorden: ["Omdat Marcus nuttig is voor het werk", "Omdat Marcus de weg goed kent", "Omdat Marcus ziek is en verzorging nodig heeft", "Omdat Marcus sterk is en zware dingen kan dragen"],
            correct: "Omdat Marcus nuttig is voor het werk",
            bijbelplaats: "2 Timoteüs 4:11 · Handelingen 15:37-39",
            uitleg: "Jaren eerder wilde Paulus Marcus niet meer meenemen op reis, omdat die hem halverwege had verlaten. Ze kregen er zelfs ruzie over met Barnabas. Nu vraagt Paulus juist om Marcus. Ook na een flinke ruzie kun je elkaar dus weer terugvinden."
        },
        {
            vraag: "Paulus schrijft wat God wil voor alle mensen. Wat is dat?",
            antwoorden: ["Dat ze gered worden", "Dat ze het zelf verdienen", "Dat alleen de besten gered worden", "Dat ze rijk worden"],
            correct: "Dat ze gered worden",
            bijbelplaats: "1 Timoteüs 2:4"
        },
        {
            vraag: "Paulus zegt dat Titus de mensen moet leren hoe ze met iedereen moeten omgaan. Hoe moeten zij zijn?",
            antwoorden: ["Vriendelijk en vredelievend", "Streng en hard", "Op je hoede, en zo min mogelijk zeggen", "Slim en gehaaid"],
            correct: "Vriendelijk en vredelievend",
            bijbelplaats: "Titus 3:2"
        },
        {
            vraag: "Timoteüs moet het goede bewaren dat hem is toevertrouwd. Wie of wat helpt hem daarbij?",
            antwoorden: ["De Heilige Geest", "De regels die hij heeft geleerd", "Timoteüs' eigen kracht", "Zijn vrienden in de gemeente"],
            correct: "De Heilige Geest",
            bijbelplaats: "2 Timoteüs 1:14"
        },
        {
            vraag: "Paulus vergelijkt geldzucht met een wortel. Waarom past dat beeld zo goed?",
            antwoorden: ["Uit een wortel groeit van alles — zo kunnen uit geldzucht allerlei verkeerde dingen groeien", "Een wortel zit in de grond en is dus vies", "Een wortel is het kleinste deel van een plant", "Een wortel is eetbaar en dus verleidelijk"],
            correct: "Uit een wortel groeit van alles — zo kunnen uit geldzucht allerlei verkeerde dingen groeien",
            bijbelplaats: "1 Timoteüs 6:10"
        },
        {
            vraag: "Paulus schrijft: \"Ik heb de goede strijd gestreden, ik heb de wedloop volbracht.\" Waar komt dat beeld vandaan?",
            antwoorden: ["Uit de sportwedstrijden van die tijd", "Uit de scheepvaart", "Uit de landbouw", "Uit de rechtszaal"],
            correct: "Uit de sportwedstrijden van die tijd",
            bijbelplaats: "2 Timoteüs 4:7-8",
            uitleg: "Het Griekse woord voor \"strijd\" werd ook gebruikt voor een sportwedstrijd. Paulus denkt aan een sporter die tot de finish doorzet. In het volgende vers noemt hij de krans die de winnaar kreeg."
        },
        {
            vraag: "Paulus schrijft aan Timoteüs: laat niemand op je neerkijken omdat je jong bent. Wat zegt dat over Timoteüs?",
            antwoorden: ["Hij was nog vrij jong, maar had al een belangrijke taak als leider", "Hij was nog een kind en mocht niet meedoen", "Hij was pas net gelovig geworden", "Hij was jonger dan alle andere gelovigen"],
            correct: "Hij was nog vrij jong, maar had al een belangrijke taak als leider",
            bijbelplaats: "1 Timoteüs 4:12"
        },
        {
            vraag: "Paulus zegt dat Timoteüs ondanks zijn jonge leeftijd een voorbeeld moet zijn. Waarin moet hij dat voorbeeld geven?",
            antwoorden: ["In wat hij zegt, zijn levenswijze, liefde, geloof en zuiverheid", "Alleen in hoe goed hij kan spreken", "Alleen in hoeveel Bijbelteksten hij kent", "Vooral in hoe streng hij anderen terechtwijst"],
            correct: "In wat hij zegt, zijn levenswijze, liefde, geloof en zuiverheid",
            bijbelplaats: "1 Timoteüs 4:12 · Jeremia 1:6-7",
            uitleg: "Paulus vertrouwt Timoteüs veel toe, ook al is hij jong. Je bent nooit te jong voor God. Toen God de profeet Jeremia riep, zei die: ik ben nog te jong. Maar God antwoordde: zeg dat niet. Ook jij hoeft niet te wachten tot je volwassen bent om anderen een goed voorbeeld te geven."
        }
    ],
    advanced: [
        {
            vraag: "Aan wie zijn 1 en 2 Timoteüs en Titus gericht?",
            antwoorden: ["Elk aan één persoon", "Aan de leiders van alle Joodse synagogen", "Aan alle gemeenten tegelijk", "Aan de keizer in Rome"],
            correct: "Elk aan één persoon",
            bijbelplaats: "1 Timoteüs 1:1-2 · 2 Timoteüs 1:1-2 · Titus 1:1-4"
        },
        {
            vraag: "Timoteüs kent iets al van jongs af aan, en Paulus schrijft dat hij eraan moet vasthouden. Wat is dat?",
            antwoorden: ["De heilige Schrift", "De wetten van Rome", "De verhalen van zijn vrienden", "De liederen van de tempel"],
            correct: "De heilige Schrift",
            bijbelplaats: "2 Timoteüs 3:14-15"
        },
        {
            vraag: "Hoe moet Titus de mensen het goede leren?",
            antwoorden: ["Door zelf het goede voorbeeld te geven", "Door hun strenge regels op te leggen", "Door veel te preken over de wet", "Door alleen de besten les te geven"],
            correct: "Door zelf het goede voorbeeld te geven",
            bijbelplaats: "Titus 2:7"
        },
        {
            vraag: "Paulus roept Timoteüs op om iets vast te grijpen waartoe God hem geroepen heeft. Wat moet hij vastgrijpen?",
            antwoorden: ["Het eeuwige leven", "De leiding over de gemeente", "Het gereedschap waarmee Paulus tenten maakte", "De wet van Mozes"],
            correct: "Het eeuwige leven",
            bijbelplaats: "1 Timoteüs 6:12"
        },
        {
            vraag: "Paulus schrijft waarop rijke mensen hun hoop moeten stellen. Waarop is dat?",
            antwoorden: ["Op God", "Op hun rijkdom", "Op hun eigen verstand", "Op invloedrijke mensen"],
            correct: "Op God",
            bijbelplaats: "1 Timoteüs 6:17"
        },
        {
            vraag: "Paulus schrijft hoe een leider van de gemeente moet zijn. Hoe is dat?",
            antwoorden: ["Gastvrij, beheerst en vriendelijk", "Streng en gevreesd, zodat niemand tegenspreekt", "Altijd vrolijk en grappig, zodat iedereen hem aardig vindt", "Slim en gehaaid, altijd op zijn voordeel uit"],
            correct: "Gastvrij, beheerst en vriendelijk",
            bijbelplaats: "1 Timoteüs 3:2-3"
        },
        {
            vraag: "Paulus schrijft: \"Ik heb de goede strijd gestreden, ik heb de wedloop volbracht.\" Wat zegt hij direct daarna?",
            antwoorden: ["Ik heb het geloof behouden", "Ik heb al mijn vijanden verslagen", "Ik heb alles begrepen", "Ik heb mijn vrijheid teruggekregen"],
            correct: "Ik heb het geloof behouden",
            bijbelplaats: "2 Timoteüs 4:7"
        },
        {
            vraag: "Hoe noemt Paulus Timoteüs en Titus in zijn brieven?",
            antwoorden: ["Mijn kind in het geloof", "Mijn trouwe leerling en volgeling", "Mijn dienaar", "Mijn vriend"],
            correct: "Mijn kind in het geloof",
            bijbelplaats: "1 Timoteüs 1:2 · Titus 1:4"
        },
        {
            vraag: "Paulus schrijft aan Timoteüs dat God ons geen geest van angst heeft gegeven. Welke drie dingen noemt hij in plaats daarvan?",
            antwoorden: ["Kracht, liefde en bezonnenheid", "Vrolijkheid, geluk en gezondheid", "Geloof, hoop en liefde", "Wijsheid, geduld en vrede"],
            correct: "Kracht, liefde en bezonnenheid",
            bijbelplaats: "2 Timoteüs 1:7",
            uitleg: "Bezonnen zijn betekent: rustig nadenken voordat je iets zegt of doet, en je niet laten meeslepen door angst of boosheid. Het Griekse woord dat Paulus gebruikt, heeft te maken met een helder en gezond verstand. In sommige vertalingen staat hier daarom \"zelfbeheersing\" of \"gematigdheid\". Paulus moedigt Timoteüs aan om zich niet door angst te laten tegenhouden: God geeft hem kracht, liefde en bezonnenheid om zijn taak te doen."
        },
        {
            vraag: "Waarvoor moet Timoteüs zich niet schamen?",
            antwoorden: ["Voor het getuigenis over Jezus", "Voor zijn eenvoudige afkomst", "Voor zijn gebrek aan kennis", "Voor de spot van anderen"],
            correct: "Voor het getuigenis over Jezus",
            bijbelplaats: "2 Timoteüs 1:8",
            uitleg: "Paulus voegt er meteen aan toe: schaam je ook niet voor mij. Paulus zat toen gevangen, en niet iedereen durfde nog bij hem te horen."
        },
        {
            vraag: "Welke \"betrouwbare uitspraak\" geeft Paulus door — waarvoor kwam Christus in de wereld?",
            antwoorden: ["Om zondaars te redden", "Om de Romeinen uit het land te verdrijven", "Om de tempel te bouwen", "Om regels te geven"],
            correct: "Om zondaars te redden",
            bijbelplaats: "1 Timoteüs 1:15",
            uitleg: "Paulus voegt eraan toe: en de grootste van die zondaars ben ik. Hij vond zichzelf niet beter dan een ander. Juist daarom wist hij hoe groot Gods genade is."
        },
        {
            vraag: "Op welk eiland had Paulus Titus achtergelaten om de gemeenten te helpen?",
            antwoorden: ["Kreta", "Cyprus", "Malta", "Patmos"],
            correct: "Kreta",
            bijbelplaats: "Titus 1:5"
        },
        {
            vraag: "Paulus schrijft aan Titus dat God ons niet redt om wat wij goed gedaan hebben, maar uit barmhartigheid. Met welk beeld beschrijft hij dat?",
            antwoorden: ["Een bad waarin je opnieuw geboren en vernieuwd wordt door de Heilige Geest", "Een weegschaal waarop je goede daden worden geteld", "Een poort die alleen opengaat voor wie genoeg gedaan heeft", "Een boek waarin al je fouten worden bijgehouden"],
            correct: "Een bad waarin je opnieuw geboren en vernieuwd wordt door de Heilige Geest",
            bijbelplaats: "Titus 3:5"
        },
        {
            vraag: "Paulus schrijft aan Timoteüs dat hij in boeien zit. Wat waren boeien?",
            antwoorden: ["Kettingen of banden waarmee een gevangene werd vastgemaakt", "Dikke touwen waarmee schepen werden vastgelegd", "De houten balken van een cel", "De zegels waarmee een gevangenis werd afgesloten"],
            correct: "Kettingen of banden waarmee een gevangene werd vastgemaakt",
            bijbelplaats: "2 Timoteüs 2:9"
        },
        {
            vraag: "Paulus schrijft over wie \"opziener\" wil worden. Wat was dat voor iemand?",
            antwoorden: ["Iemand die leiding gaf aan een gemeente en toezicht hield", "Iemand die bij de stadspoort de wacht hield", "Iemand die de boeken van de gemeente bijhield", "Iemand die de zieken bezocht en eten rondbracht"],
            correct: "Iemand die leiding gaf aan een gemeente en toezicht hield",
            bijbelplaats: "1 Timoteüs 3:1-2",
            uitleg: "Het Griekse woord is episkopos: iemand die toezicht houdt. Via het Latijn is daar later ons woord \"bisschop\" uit ontstaan. In de brieven van Paulus gaat het om iemand die leiding gaf aan een plaatselijke gemeente of kerk. Hoe die taak er nu uitziet, verschilt per kerk. In de Katholieke Kerk is de bisschop de leider van een bisdom: een gebied met veel parochies. Katholieken zien de bisschoppen als opvolgers van de apostelen. In veel protestantse kerken houden ouderlingen toezicht op de gemeente."
        }
    ],
    expert: [
        {
            vraag: "Paulus kijkt in zijn brief aan Timoteüs terug op zijn eigen verleden, en hij verzacht niets. Hoe noemt hij zichzelf zoals hij vroeger was?",
            antwoorden: ["Een godslasteraar en vervolger die anderen kwaad deed", "Een tollenaar die geld van anderen afpakte", "Een Romeinse soldaat die christenen bewaakte", "Een visser die nooit over God nadacht"],
            correct: "Een godslasteraar en vervolger die anderen kwaad deed",
            bijbelplaats: "1 Timoteüs 1:13"
        },
        {
            vraag: "In welke stad had Paulus Timoteüs achtergelaten om de gemeente te helpen?",
            antwoorden: ["Efeze", "Alexandrië", "Korinte", "Rome"],
            correct: "Efeze",
            bijbelplaats: "1 Timoteüs 1:3"
        },
        {
            vraag: "Paulus waarschuwt tegen de jacht op geld met een nuchtere waarheid over geboorte en dood. Wat schrijft hij?",
            antwoorden: ["We hebben niets meegebracht in de wereld, en nemen er ook niets uit mee", "Wie veel bezit heeft, hoeft zich geen zorgen te maken", "Wie veel geld heeft, kan alles kopen waar hij gelukkig van wordt", "Wie arm geboren wordt, blijft altijd arm"],
            correct: "We hebben niets meegebracht in de wereld, en nemen er ook niets uit mee",
            bijbelplaats: "1 Timoteüs 6:7 · Job 1:21",
            uitleg: "Job zei eeuwen eerder bijna hetzelfde, toen hij alles kwijtraakte: naakt ben ik geboren, en naakt ga ik weer heen. Wat echt telt, kun je niet kopen."
        },
        {
            vraag: "Tegen het einde van 1 Timoteüs staat een lofzang op God. Met welke titel wordt God daar genoemd?",
            antwoorden: ["De Koning der koningen en de Heer der heren", "De Rots waarop Israël altijd kon bouwen", "De Beschermer van alle zeevaarders", "De Wijnstok waar de gelovigen als ranken aan zitten"],
            correct: "De Koning der koningen en de Heer der heren",
            bijbelplaats: "1 Timoteüs 6:15 · Openbaring 19:16",
            uitleg: "In het boek Openbaring krijgt Jezus precies dezelfde titel: Koning der koningen en Heer der heren."
        },
        {
            vraag: "Paulus zegt tegen Timoteüs: \"wakker het vuur weer aan.\" Wat bedoelt hij?",
            antwoorden: ["Gebruik de gave die God je heeft gegeven", "Word vuriger in het straffen van zonde", "Vernieuw je band met de gemeente", "Bid dag en nacht zonder ophouden"],
            correct: "Gebruik de gave die God je heeft gegeven",
            bijbelplaats: "2 Timoteüs 1:6",
            uitleg: "Een vuur dat je niet opstookt, dooft langzaam uit. Zo is het ook met een gave van God: je moet hem blijven gebruiken. Timoteüs had die gave gekregen toen Paulus hem de handen oplegde."
        },
        {
            vraag: "Paulus gebruikt in 2 Timoteüs drie beelden uit het gewone leven voor iemand die Christus dient. Welke drie noemt hij?",
            antwoorden: ["Een soldaat, een sportman en een boer", "Een koning, een priester en een profeet", "Een visser, een herder en een timmerman", "Een koopman, een schrijver en een arts"],
            correct: "Een soldaat, een sportman en een boer",
            bijbelplaats: "2 Timoteüs 2:3-6"
        },
        {
            vraag: "Paulus zit als een misdadiger in boeien. Welke opvallende tegenstelling noemt hij direct daarna?",
            antwoorden: ["Hij is geboeid, maar Gods woord niet", "Hij zit gevangen, maar zijn vrienden zijn vrij", "Hij wordt gestraft, maar zijn bewakers geloven", "Hij is geboeid, maar zal snel worden vrijgelaten"],
            correct: "Hij is geboeid, maar Gods woord niet",
            bijbelplaats: "2 Timoteüs 2:9"
        },
        {
            vraag: "In een groot huis staan voorwerpen van goud en zilver, maar ook van hout en aardewerk. Wat moet iemand doen om zelf zo'n voorwerp voor bijzonder gebruik te worden?",
            antwoorden: ["Zichzelf reinigen van het verkeerde", "Rijk worden", "Veel leren", "Een zo hoog mogelijke functie in de gemeente krijgen"],
            correct: "Zichzelf reinigen van het verkeerde",
            bijbelplaats: "2 Timoteüs 2:20-21"
        },
        {
            vraag: "Paulus schrijft dat er voor hem een \"krans\" klaarligt. Wat voor krans is dat?",
            antwoorden: ["De krans van de gerechtigheid", "Een krans van bloemen", "Een krans van veren", "De lauwerkrans van de keizer"],
            correct: "De krans van de gerechtigheid",
            bijbelplaats: "2 Timoteüs 4:8",
            uitleg: "Paulus zegt erbij dat die krans niet alleen voor hem klaarligt, maar voor iedereen die met verlangen uitkijkt naar de komst van Jezus."
        },
        {
            vraag: "In 2 Timoteüs schrijft Paulus verdrietig over Demas, een medewerker die hem in de steek heeft gelaten. Wat was de reden dat Demas wegging?",
            antwoorden: ["Hij hield meer van deze wereld", "Hij werd ziek en moest naar huis", "Hij was het niet eens met Paulus' leer", "Hij werd zelf gevangengenomen"],
            correct: "Hij hield meer van deze wereld",
            bijbelplaats: "2 Timoteüs 4:10 · Kolossenzen 4:14 · Filemon 24",
            uitleg: "Eerder deed Demas nog de groeten in de brieven aan de Kolossenzen en aan Filemon. Paulus noemde hem toen zijn medewerker."
        },
        {
            vraag: "Wie zegt Paulus in 2 Timoteüs dat nog bij hem is?",
            antwoorden: ["Alleen Lucas", "Alleen Petrus", "Alleen Timoteüs", "Niemand"],
            correct: "Alleen Lucas",
            bijbelplaats: "2 Timoteüs 4:11"
        },
        {
            vraag: "Welke spullen vraagt Paulus aan Timoteüs om voor hem mee te brengen?",
            antwoorden: ["Zijn mantel, zijn boekrollen en vooral de perkamenten", "Brood, water en een olielamp", "Een zwaard, een schild en zijn brieven", "Vijgen, dadels en een kruik honing"],
            correct: "Zijn mantel, zijn boekrollen en vooral de perkamenten",
            bijbelplaats: "2 Timoteüs 4:13, 21",
            uitleg: "Een paar zinnen verder vraagt Paulus of Timoteüs vóór de winter wil komen. In de gevangenis was het koud, en Paulus wilde graag zijn eigen mantel en boeken bij zich hebben."
        },
        {
            vraag: "Toen Paulus zich voor de rechter moest verdedigen, kwam er niemand voor hem op. Iedereen liet hem in de steek. Wat schrijft hij daarover?",
            antwoorden: ["Ik bid dat het hun niet wordt aangerekend", "Ik zal het hun nooit vergeven", "Ik ga nooit meer met hen praten", "Ik had het kunnen weten"],
            correct: "Ik bid dat het hun niet wordt aangerekend",
            bijbelplaats: "2 Timoteüs 4:16 · Lucas 23:34 · Handelingen 7:60",
            uitleg: "Zo deed Jezus ook aan het kruis, en Stefanus toen hij gestenigd werd: ze baden voor de mensen die hun kwaad deden."
        },
        {
            vraag: "Paulus vertrok zelf en liet Titus achter om het werk af te maken. Wat moest Titus in elke stad regelen?",
            antwoorden: ["Geschikte leiders aanstellen voor de gemeenten", "In elke stad een grote kerk bouwen", "Belasting innen", "Scholen openen"],
            correct: "Geschikte leiders aanstellen voor de gemeenten",
            bijbelplaats: "Titus 1:5"
        },
        {
            vraag: "Welke vier leeftijdsgroepen spreekt Paulus achter elkaar aan in Titus 2?",
            antwoorden: ["Oudere mannen, oudere vrouwen, jonge vrouwen en jonge mannen", "Oudere mannen, oudere vrouwen, kinderen en tieners", "Volwassen mannen, volwassen vrouwen, jongens en meisjes", "Ouderen, volwassenen, jongeren en kinderen"],
            correct: "Oudere mannen, oudere vrouwen, jonge vrouwen en jonge mannen",
            bijbelplaats: "Titus 2:2-6"
        },
        {
            vraag: "Wat voor eiland was Kreta in de tijd van Paulus?",
            antwoorden: ["Een groot eiland in de Middellandse Zee met veel steden en havens", "Een klein rotseiland waar bijna niemand woonde", "Een eiland vlak voor de kust van Israël", "Een onbewoond eiland waar schepen alleen bij storm kwamen"],
            correct: "Een groot eiland in de Middellandse Zee met veel steden en havens",
            bijbelplaats: "Titus 1:5 · Handelingen 2:11; 27:7-12",
            uitleg: "Kreta is een groot eiland in de Middellandse Zee met veel steden en havens. In de tijd van Paulus hoorde het bij het Romeinse Rijk en lag het aan belangrijke vaarroutes. Op Kreta woonden al eeuwen Joodse gemeenschappen. In Handelingen worden ook Kretenzers genoemd die met Pinksteren in Jeruzalem waren. Dat is iets anders dan de groepen gelovigen in Jezus waarover Paulus later aan Titus schrijft. Titus kreeg de opdracht om in verschillende steden oudsten aan te stellen voor deze gemeenten. Sommige van die eerste christenen kunnen Joods zijn geweest, maar de Bijbel vertelt niet precies hoe die gemeenten op Kreta waren ontstaan."
        },
        {
            vraag: "In de tijd van Paulus schreven mensen onder andere op perkament. Wat is perkament?",
            antwoorden: ["Dun bewerkte dierenhuid om op te schrijven", "Fijn geweven linnen om boekrollen in te wikkelen", "Dunne houten plankjes met was erop", "Geperst riet uit Egypte"],
            correct: "Dun bewerkte dierenhuid om op te schrijven",
            bijbelplaats: "2 Timoteüs 4:13",
            uitleg: "Perkament was duurder dan papyrus, het geperste riet uit Egypte, maar het ging veel langer mee. Het woord komt van de stad Pergamum, waar veel perkament gemaakt werd. Pergamum is ook een van de zeven steden uit Openbaring."
        }
    ]
};

// =========================================================================
// Kolossenzen & Filemon — vragenpool (52 vragen: beginner 16, advanced 20,
// expert 16). Gebundeld boek: één quiz, één trofee (trofee_kolossenzen_filemon).
// Formaat gelijk aan de andere boeken: vragenData["Kolossenzen & Filemon"] met
// drie niveaus (beginner / advanced / expert). Per vraag: vraag, antwoorden[],
// correct (exact gelijk aan één antwoord), bijbelplaats. Niveau-indeling zoals
// goedgekeurd door Roel. Filemon heeft één hoofdstuk; verzen als "Filemon 10".
// =========================================================================
vragenData["Kolossenzen & Filemon"] = {
    beginner: [
        {
            vraag: "Aan de gelovigen in welke stad schreef Paulus de brief aan de Kolossenzen?",
            antwoorden: ["Kolosse", "Korinte", "Filippi", "Efeze"],
            correct: "Kolosse",
            bijbelplaats: "Kolossenzen 1:2",
            uitleg: "Kolosse was een kleine stad in het binnenland van wat nu Turkije is. De brief is genoemd naar de mensen die daar woonden: de Kolossenzen."
        },
        {
            vraag: "Hoe kwam de brief van Paulus bij de gelovigen in Kolosse terecht?",
            antwoorden: ["Vrienden van Paulus namen hem mee op hun reis", "Een Romeinse soldaat bracht hem in opdracht van de keizer", "Hij werd met de post van de stad bezorgd", "Een postduif vloog ermee naar Kolosse"],
            correct: "Vrienden van Paulus namen hem mee op hun reis",
            bijbelplaats: "Kolossenzen 4:7-9",
            uitleg: "Het Romeinse Rijk had wel een postdienst, maar die was alleen voor de keizer en zijn bestuurders. Gewone mensen gaven hun brieven mee aan iemand die die kant op reisde. Paulus stuurde zijn medewerker Tychikus, en Onesimus reisde met hem mee. Zij konden de gelovigen ook vertellen hoe het met Paulus ging."
        },
        {
            vraag: "Paulus zegt: zoek de dingen die \"boven\" zijn. Wat bedoelt hij?",
            antwoorden: ["Richt je op God en de hemel", "Klim vaak een berg op", "Kijk zo veel mogelijk omhoog", "Ga hoog op een heuvel wonen"],
            correct: "Richt je op God en de hemel",
            bijbelplaats: "Kolossenzen 3:1-2"
        },
        {
            vraag: "Paulus schrijft over de manier waarop je alles moet doen wat je onder handen hebt. Wat zegt hij daarover?",
            antwoorden: ["Doe het van harte, voor de Heer", "Doe het zo snel mogelijk", "Doe het alleen als anderen kijken", "Doe het alleen als je er zin in hebt"],
            correct: "Doe het van harte, voor de Heer",
            bijbelplaats: "Kolossenzen 3:23"
        },
        {
            vraag: "Hoe moeten de gelovigen elkaar behandelen als iemand iets verkeerd doet?",
            antwoorden: ["Elkaar vergeven, zoals de Heer hen vergaf", "Elkaar streng straffen, zodat het niet nog eens gebeurt", "Doen alsof er helemaal niets gebeurd is", "Gewoon de ander terugpakken"],
            correct: "Elkaar vergeven, zoals de Heer hen vergaf",
            bijbelplaats: "Kolossenzen 3:13"
        },
        {
            vraag: "Wie wordt naast Paulus als medeafzender van de brief aan de Kolossenzen genoemd?",
            antwoorden: ["Timoteüs", "Petrus", "Johannes", "Jakobus"],
            correct: "Timoteüs",
            bijbelplaats: "Kolossenzen 1:1"
        },
        {
            vraag: "Wat voor soort bijbelboek is Filemon?",
            antwoorden: ["Een korte, persoonlijke brief", "Een lang evangelie", "Een verslag van een van de grote reizen", "Een lang gebed voor de hele kerk"],
            correct: "Een korte, persoonlijke brief",
            bijbelplaats: "Filemon 1",
            uitleg: "Filemon is de kortste brief van Paulus in de Bijbel: hij bestaat uit maar één hoofdstuk. Paulus schreef hem aan Filemon, die hij zijn geliefde medewerker noemt."
        },
        {
            vraag: "Paulus schrijft dat de gelovigen alles wat ze zeggen of doen, in iemands naam moeten doen. In wiens naam is dat?",
            antwoorden: ["De Heer Jezus", "De keizer", "Paulus zelf", "Mozes"],
            correct: "De Heer Jezus",
            bijbelplaats: "Kolossenzen 3:17"
        },
        {
            vraag: "Paulus schrijft dat de gelovigen iets moeten laten \"heersen\" in hun hart. Wat is dat?",
            antwoorden: ["De vrede van Christus", "De boosheid", "De strijd tegen andere gelovigen", "De jaloezie"],
            correct: "De vrede van Christus",
            bijbelplaats: "Kolossenzen 3:15"
        },
        {
            vraag: "Paulus schrijft aan de Kolossenzen dat ze ergens trouw aan moeten blijven, dankbaar en waakzaam. Waaraan moeten ze trouw blijven?",
            antwoorden: ["Aan het gebed", "Aan het werk", "Aan de regels", "Aan de tempel"],
            correct: "Aan het gebed",
            bijbelplaats: "Kolossenzen 4:2"
        },
        {
            vraag: "Paulus noemt Onesimus zijn \"kind\" in het geloof. Waarom noemt hij hem zo?",
            antwoorden: ["Omdat Onesimus door hem tot geloof was gekomen", "Omdat Paulus hem als baby had opgevoed", "Omdat Onesimus familie van Paulus was", "Omdat Onesimus nog maar een kind was"],
            correct: "Omdat Onesimus door hem tot geloof was gekomen",
            bijbelplaats: "Filemon 10",
            uitleg: "Onesimus was een slaaf van Filemon, die een medewerker van Paulus was. Paulus zat gevangen toen Onesimus door hem tot geloof kwam. Daarom noemt hij hem zijn kind: geen kind van vlees en bloed, maar een kind in het geloof."
        },
        {
            vraag: "Paulus schrijft hoe de gelovigen moeten zingen voor God. Hoe moeten ze dat doen?",
            antwoorden: ["Met psalmen en liederen, dankbaar in hun hart", "Zo hard mogelijk, zodat iedereen het hoort", "Alleen als ze een mooie stem hebben", "Alleen op grote feestdagen"],
            correct: "Met psalmen en liederen, dankbaar in hun hart",
            bijbelplaats: "Kolossenzen 3:16"
        },
        {
            vraag: "Paulus schrijft dat de gelovigen iets uit hun oude leven moeten wegdoen. Wat is dat?",
            antwoorden: ["Slechte dingen zoals woede, kwaadspreken en gemene taal", "Alle leuke dingen", "Elk contact met mensen die anders geloven", "Alles wat je vroeger geleerd hebt"],
            correct: "Slechte dingen zoals woede, kwaadspreken en gemene taal",
            bijbelplaats: "Kolossenzen 3:8"
        },
        {
            vraag: "Paulus zegt dat zijn medewerker Epafras hard voor de Kolossenzen werkt. Waarmee doet hij dat?",
            antwoorden: ["Met bidden", "Met bouwen", "Met reizen", "Met koken"],
            correct: "Met bidden",
            bijbelplaats: "Kolossenzen 4:12-13",
            uitleg: "Epafras kwam zelf uit Kolosse. Paulus schrijft dat hij in zijn gebeden voor hen strijdt. Het Griekse woord daarvoor gebruikte men ook voor sporters die zich in een wedstrijd helemaal gaven."
        },
        {
            vraag: "Aan het slot van zijn brief aan de Kolossenzen doet Paulus de groeten van een geliefde medewerker die arts was. Hoe heette deze arts?",
            antwoorden: ["Lucas", "Marcus", "Demas", "Aristarchus"],
            correct: "Lucas",
            bijbelplaats: "Kolossenzen 4:14 · Handelingen 16:10 · Filemon 24",
            uitleg: "Al vroeg zagen de eerste christenen in deze arts de schrijver van het evangelie van Lucas en van het boek Handelingen. Lucas reisde vaak met Paulus mee, ook toen Paulus gevangen zat."
        },
        {
            vraag: "Paulus gebruikt het beeld van een schuldbriefje dat tegen ons getuigt. In één zin vertelt hij wat God ermee gedaan heeft. Wat gebeurde er met dat briefje?",
            antwoorden: ["God heeft het uitgewist en aan het kruis genageld", "God bewaart het tot het laatste oordeel", "God heeft het aan de engelen gegeven", "God laat ons het zelf afbetalen"],
            correct: "God heeft het uitgewist en aan het kruis genageld",
            bijbelplaats: "Kolossenzen 2:14",
            uitleg: "Zo'n briefje was het bewijs dat je iemand nog iets schuldig was. Paulus laat zien: door het kruis van Jezus is onze schuld helemaal weggenomen."
        }
    ],
    advanced: [
        {
            vraag: "Waarmee moeten de gelovigen zich \"kleden\", schrijft Paulus?",
            antwoorden: ["Met medelijden, vriendelijkheid en zachtmoedigheid", "Met trots, zodat iedereen ziet wie ze zijn", "Met een ijzeren wapenrusting", "Met witte gewaden"],
            correct: "Met medelijden, vriendelijkheid en zachtmoedigheid",
            bijbelplaats: "Kolossenzen 3:12",
            uitleg: "Zachtmoedig betekent: niet ruw of hard, maar mild in de manier waarop je met anderen omgaat. Het heeft niets met zwak zijn te maken. Iemand die zachtmoedig is, kán best boos worden, maar kiest ervoor dat niet op een ander af te reageren. Paulus zet het hier in een rijtje met medelijden en vriendelijkheid: eigenschappen die je niet aan iemand ziet, maar wel merkt zodra het ergens om spant."
        },
        {
            vraag: "Paulus noemt Jezus \"het beeld van de onzichtbare God\". Wat bedoelt hij?",
            antwoorden: ["In Jezus zie je hoe God is", "Jezus lijkt op een schilderij", "God is altijd onzichtbaar gebleven", "Jezus is door God gemaakt"],
            correct: "In Jezus zie je hoe God is",
            bijbelplaats: "Kolossenzen 1:15 · Johannes 1:18; 14:9",
            uitleg: "Niemand heeft God ooit gezien. Maar Jezus zei zelf: wie Mij gezien heeft, heeft de Vader gezien. Wie wil weten hoe God is, kan kijken naar wat Jezus zei en deed."
        },
        {
            vraag: "Paulus noemt één ding dat de gelovigen \"over alles heen\" moeten aantrekken. Wat is dat?",
            antwoorden: ["De liefde", "De vrede", "Het geduld", "De vriendelijkheid"],
            correct: "De liefde",
            bijbelplaats: "Kolossenzen 3:14",
            uitleg: "Paulus noemt de liefde de band die alles bij elkaar houdt. Zonder liefde vallen alle andere goede eigenschappen uit elkaar."
        },
        {
            vraag: "Wat vraagt Paulus aan Filemon over Onesimus?",
            antwoorden: ["Om hem terug te ontvangen als een broeder", "Om hem te straffen", "Om hem weg te sturen", "Om hem aan een andere meester te verkopen"],
            correct: "Om hem terug te ontvangen als een broeder",
            bijbelplaats: "Filemon 16-17"
        },
        {
            vraag: "De naam Onesimus betekent \"nuttig\". Welke woordgrap maakt Paulus daarmee?",
            antwoorden: ["Vroeger was hij onbruikbaar, nu juist goed bruikbaar", "Hij zou zijn naam pas veel later helemaal waarmaken", "Zijn naam paste niet bij hem", "Hij moest nog nuttig worden"],
            correct: "Vroeger was hij onbruikbaar, nu juist goed bruikbaar",
            bijbelplaats: "Filemon 11",
            uitleg: "Onesimus is een Griekse naam en betekent \"nuttig\". Paulus schrijft dat hij vroeger achrēstos was, \"onbruikbaar\", en nu euchrēstos, \"goed bruikbaar\". Voor iemand die Grieks sprak, klonk dat als een knipoog bij zijn naam."
        },
        {
            vraag: "Wat biedt Paulus aan over de schuld die Onesimus misschien nog had?",
            antwoorden: ["Paulus zal het zelf betalen", "De schuld hoeft van niemand betaald te worden", "Filemon moet het kwijtschelden", "Onesimus moet ervoor werken"],
            correct: "Paulus zal het zelf betalen",
            bijbelplaats: "Filemon 18-19",
            uitleg: "Paulus schrijft dit met zijn eigen hand: \"Ik, Paulus, zal het betalen.\" Zo neemt hij de schuld van een ander op zich. Dat doet denken aan wat Jezus voor ons deed."
        },
        {
            vraag: "Hoe noemt Paulus zichzelf meteen aan het begin van de brief aan Filemon?",
            antwoorden: ["Een gevangene van Christus", "Een rechter", "Een soldaat", "Een machtige leraar van de wet"],
            correct: "Een gevangene van Christus",
            bijbelplaats: "Filemon 1, 8-9",
            uitleg: "In de meeste brieven noemt Paulus zichzelf aan het begin een apostel. Tegen Filemon doet hij dat niet. Hij wil hem niets bevelen, maar hem vragen als vriend."
        },
        {
            vraag: "Paulus noemt Christus het \"hoofd\". Waarvan is Hij het hoofd?",
            antwoorden: ["Van de kerk, Zijn lichaam", "Van het Romeinse Rijk", "Van de tempel", "Van de synagoge"],
            correct: "Van de kerk, Zijn lichaam",
            bijbelplaats: "Kolossenzen 1:18"
        },
        {
            vraag: "Paulus hoopt binnenkort zelf bij Filemon op bezoek te komen. Wat vraagt hij hem daarom alvast klaar te maken?",
            antwoorden: ["Een logeerkamer", "Een maaltijd", "Een geschenk", "Een antwoordbrief"],
            correct: "Een logeerkamer",
            bijbelplaats: "Filemon 22"
        },
        {
            vraag: "Paulus zegt dat God de gelovigen heeft overgebracht van het ene rijk naar het andere. Van welk rijk naar welk rijk gingen zij?",
            antwoorden: ["Van de duisternis naar het rijk van Gods Zoon", "Van Egypte naar het beloofde land", "Van het land van de vijand naar het huis van de koning", "Van de tempel naar de hemel"],
            correct: "Van de duisternis naar het rijk van Gods Zoon",
            bijbelplaats: "Kolossenzen 1:13"
        },
        {
            vraag: "Paulus noemt Christus de \"eerstgeborene\". Waarvan is Hij de eerstgeborene?",
            antwoorden: ["Van heel de schepping", "Van de familie van Jozef", "Van de twaalf leerlingen", "Van de gemeente in Kolosse"],
            correct: "Van heel de schepping",
            bijbelplaats: "Kolossenzen 1:15-17 · Psalm 89:28",
            uitleg: "Het woord eerstgeborene betekent in de Bijbel niet altijd degene die letterlijk als eerste geboren werd. Het kan ook wijzen op rang, eer en gezag. Een duidelijk voorbeeld staat in Psalm 89:28. Daar noemt God de koning uit het huis van David Zijn \"eerstgeborene\" en legt Hij meteen uit wat daarmee bedoeld wordt: de hoogste van de koningen der aarde.\n\nDat helpt om Kolossenzen 1:15 te begrijpen. Wanneer Paulus Christus \"de eerstgeborene van heel de schepping\" noemt, bedoelt hij dat Christus boven de hele schepping staat. Dat blijkt ook uit wat Paulus onmiddellijk daarna schrijft: alles is door Christus geschapen en Hij bestaat vóór alles."
        },
        {
            vraag: "Paulus noemt Marcus familie van Barnabas. Welke familieband hadden zij?",
            antwoorden: ["Ze waren neven van elkaar: Marcus was een zoon van een oom of tante van Barnabas", "Ze waren broers: ze hadden dezelfde vader", "Barnabas was de vader van Marcus", "Marcus was de oom van Barnabas"],
            correct: "Ze waren neven van elkaar: Marcus was een zoon van een oom of tante van Barnabas",
            bijbelplaats: "Kolossenzen 4:10",
            uitleg: "Paulus gebruikt het Griekse woord anepsios. Dat betekent: de zoon van een oom of tante. In het Nederlands zeggen we daar ook \"neef\" tegen, net als tegen de zoon van een broer of zus. Daarom staat er in sommige oudere vertalingen iets anders."
        },
        {
            vraag: "Paulus vraagt de Kolossenzen om hun brief ook in een andere stad te laten voorlezen. Welke stad noemt hij?",
            antwoorden: ["Laodicea", "Rome", "Jeruzalem", "Efeze"],
            correct: "Laodicea",
            bijbelplaats: "Kolossenzen 4:16 · Openbaring 3:14",
            uitleg: "Laodicea lag nog geen twintig kilometer van Kolosse. Later krijgen de gelovigen daar ook een brief van Jezus zelf, in het boek Openbaring."
        },
        {
            vraag: "Waar was Paulus zo zeker van toen hij aan Filemon schreef?",
            antwoorden: ["Dat Filemon zelfs méér zou doen dan hij vroeg", "Dat Filemon zijn verzoek zonder meer zou weigeren", "Dat Filemon hem geld zou sturen", "Dat Filemon niets zou doen"],
            correct: "Dat Filemon zelfs méér zou doen dan hij vroeg",
            bijbelplaats: "Filemon 21"
        },
        {
            vraag: "Paulus schrijft dat in Christus \"de volheid van God\" woont. Wat bedoelt hij daarmee?",
            antwoorden: ["God is volledig in Jezus aanwezig", "Jezus is een gewone profeet", "God woont vooral in de tempel", "Jezus werd pas later God"],
            correct: "God is volledig in Jezus aanwezig",
            bijbelplaats: "Kolossenzen 2:9"
        },
        {
            vraag: "Paulus groet \"de gemeente die bij jou aan huis samenkomt\". Waar kwamen de eerste christenen buiten Jeruzalem meestal bij elkaar?",
            antwoorden: ["In gewone woonhuizen, want speciale kerkgebouwen waren er nog niet", "In de tempel van Jeruzalem, elke week opnieuw", "In het theater van de stad, omdat daar ruimte was", "In de bibliotheek van de stad, waar de boekrollen lagen"],
            correct: "In gewone woonhuizen, want speciale kerkgebouwen waren er nog niet",
            bijbelplaats: "Filemon 2 · Romeinen 16:5 · 1 Korintiërs 16:19"
        },
        {
            vraag: "Paulus schrijft over Onesimus dat hij meer is dan een slaaf. Wat was iemands positie als slaaf in het Romeinse Rijk?",
            antwoorden: ["Hij was eigendom van zijn meester en kon gekocht en verkocht worden", "Hij was een knecht die elk jaar opnieuw zijn loon afsprak", "Hij was een gevangene die na zijn straf weer vrij kwam", "Hij was een leerling die bij zijn meester in huis een vak leerde"],
            correct: "Hij was eigendom van zijn meester en kon gekocht en verkocht worden",
            bijbelplaats: "Filemon 16"
        },
        {
            vraag: "In Kolossenzen 3:15 staat dat de vrede van Christus in je hart moet beslissen. Het Griekse woord dat Paulus daar gebruikt, komt uit de sport. Wie had die taak bij een wedstrijd?",
            antwoorden: ["De scheidsrechter, die besliste wie er gewonnen had", "De trainer, die de sporters voor de wedstrijd klaarmaakte", "De toeschouwers, die met hun gejuich de winnaar kozen", "De sterkste sporter, die de anderen vertelde wat ze moesten doen"],
            correct: "De scheidsrechter, die besliste wie er gewonnen had",
            bijbelplaats: "Kolossenzen 3:15",
            uitleg: "Het woord brabeuō betekent \"scheidsrechter zijn\". Paulus laat de vrede van Christus de knoop doorhakken: als je twijfelt wat je moet doen, maar ook als je het met elkaar oneens bent, want jullie zijn samen geroepen tot één lichaam."
        },
        {
            vraag: "In Kolossenzen 2:15 beschrijft Paulus de overwinning van Christus met een beeld uit Rome: een veldheer die na een grote overwinning een triomftocht hield. Wat gebeurde er tijdens zo'n optocht?",
            antwoorden: ["De veldheer trok door de stad en voerde zijn overwonnen vijanden met zich mee", "De veldheer liet zijn vijanden vrij en gaf hun een geschenk mee naar huis", "De veldheer trok zich terug in de bergen om uit te rusten", "De veldheer rende door de hele stad om te laten zien hoe snel hij was"],
            correct: "De veldheer trok door de stad en voerde zijn overwonnen vijanden met zich mee",
            bijbelplaats: "Kolossenzen 2:15 · 2 Korintiërs 2:14",
            uitleg: "Het werkwoord thriambeuō betekent \"in een triomftocht meevoeren\". Iedereen in de stad kon dan zien wie er gewonnen had. Paulus zegt: de machten die tegen God ingingen, zijn aan het kruis overwonnen, voor ieder zichtbaar."
        },
        {
            vraag: "In Kolossenzen 3:11 noemt Paulus de Scythen. Wat voor volk waren dat?",
            antwoorden: ["Een ruitervolk uit het noorden, dat de Grieken als erg onbeschaafd zagen", "Een volk van kooplieden uit Egypte, dat handel dreef in graan", "Een Joodse groep die in de woestijn leefde en veel bad", "Een volk dat zijn hele leven op boten woonde en nooit aan land kwam"],
            correct: "Een ruitervolk uit het noorden, dat de Grieken als erg onbeschaafd zagen",
            bijbelplaats: "Kolossenzen 3:11",
            uitleg: "De Scythen leefden ten noorden van de Zwarte Zee. Voor Grieken en Romeinen waren zij het voorbeeld van een wild volk. Paulus noemt ze juist om te zeggen dat in Christus ook zij één zijn met de anderen, net als Griek en Jood: Christus is alles en in allen."
        }
    ],
    expert: [
        {
            vraag: "Uit Kolossenzen blijkt dat de gelovigen daar het goede nieuws niet van Paulus, maar van Epafras hadden geleerd. Wat zegt dat over Paulus' band met hen?",
            antwoorden: ["Hij kende veel van hen nog niet persoonlijk", "Hij had de gemeente zelf gesticht en kende iedereen", "Hij had jarenlang in Kolosse gewoond", "Hij was daar als kind opgegroeid"],
            correct: "Hij kende veel van hen nog niet persoonlijk",
            bijbelplaats: "Kolossenzen 1:7; 2:1"
        },
        {
            vraag: "Paulus schrijft dat Christus er \"eerder dan alles\" was. Wat bedoelt hij daarmee?",
            antwoorden: ["Christus bestond al voordat er iets gemaakt werd", "Christus kwam als eerste in Kolosse aan", "Christus was de eerste leerling van Johannes", "Christus sprak als eerste in de tempel"],
            correct: "Christus bestond al voordat er iets gemaakt werd",
            bijbelplaats: "Kolossenzen 1:17"
        },
        {
            vraag: "In zijn brief aan de Kolossenzen vertelt Paulus dat God een geheim had, dat eeuwenlang verborgen bleef voor alle generaties. Nu is het eindelijk bekendgemaakt, en het bleek geen ingewikkelde formule te zijn. Wat is dat geheim?",
            antwoorden: ["Christus is in jullie, en dat is de hoop op Gods heerlijkheid", "De dag waarop Jezus terugkomt", "Waar de ark van het verbond verstopt is", "Een geheime formule waarmee je zelf allerlei wonderen kunt verrichten"],
            correct: "Christus is in jullie, en dat is de hoop op Gods heerlijkheid",
            bijbelplaats: "Kolossenzen 1:27 · Efeziërs 3:6",
            uitleg: "Paulus schrijft dit aan gelovigen die geen Jood waren. Dat juist ook in hen Christus woont, was het grote nieuws: Gods belofte is voor alle volken. In zijn brief aan de Efeziërs beschrijft hij hetzelfde geheim."
        },
        {
            vraag: "Paulus waarschuwt de Kolossenzen voor mensen die hen met mooie praatjes willen misleiden. Hij schrijft dat de echte schatten verborgen liggen in Christus zelf. Welke schatten zijn dat?",
            antwoorden: ["Alle wijsheid en kennis", "Alle goud van de tempel", "Alle boeken van de profeten", "Alle namen van de gelovigen"],
            correct: "Alle wijsheid en kennis",
            bijbelplaats: "Kolossenzen 2:2-4"
        },
        {
            vraag: "Paulus waarschuwt de Kolossenzen dat niemand hen \"als buit meesleept\". Waarmee kan dat gebeuren?",
            antwoorden: ["Met filosofie en holle misleiding die alleen op mensen berust", "Met mooie beloften over rijkdom en macht", "Met soldaten van de keizer", "Met verhalen over verre landen"],
            correct: "Met filosofie en holle misleiding die alleen op mensen berust",
            bijbelplaats: "Kolossenzen 2:8",
            uitleg: "Filosofie betekent \"liefde voor wijsheid\", en daar is niets mis mee. Paulus waarschuwt voor een leer die wijs lijkt, maar door mensen bedacht is en Christus aan de kant schuift."
        },
        {
            vraag: "Paulus schrijft aan de Kolossenzen dat je bij de doop met Christus begraven wordt, en ook met Hem opstaat. Waardoor sta je met Hem op?",
            antwoorden: ["Door het geloof in God, die Jezus opwekte: je oude leven ligt achter je, en je begint een nieuw leven", "Door zelf elke dag heel goed je best te doen, zodat God tevreden over je is", "Door een geheime kennis die alleen ingewijden hebben", "Door de naam te noemen van wie jou gedoopt heeft: dat maakt je doop pas echt"],
            correct: "Door het geloof in God, die Jezus opwekte: je oude leven ligt achter je, en je begint een nieuw leven",
            bijbelplaats: "Kolossenzen 2:12; 3:9-14",
            uitleg: "In de doop sterft als het ware de oude mens, met zijn verkeerde neigingen. Wat opstaat is een nieuw mens, die leeft zoals God het bedoeld heeft. Even verder schrijft Paulus waar dat nieuwe leven om draait: de liefde."
        },
        {
            vraag: "In Kolossenzen 2:14 schrijft Paulus over een schuldbewijs dat tegen ons getuigde. Wat was zo'n schuldbewijs?",
            antwoorden: ["Een briefje dat iemand zelf ondertekende, waarop stond hoeveel hij nog moest betalen", "Een lijst met alle wetten die in de stad golden", "Een vonnis dat de rechter uitsprak over iemand die iets had gestolen", "Een bord dat de schuldeiser aan de deur van de schuldenaar spijkerde"],
            correct: "Een briefje dat iemand zelf ondertekende, waarop stond hoeveel hij nog moest betalen",
            bijbelplaats: "Kolossenzen 2:14",
            uitleg: "Het Griekse woord cheirographon betekent letterlijk \"handschrift\". Zo noemde men een schuldbekentenis die iemand met eigen hand schreef of tekende. De inkt van toen kon je met water van de papyrus afwassen, en Paulus gebruikt precies dat woord: uitwissen. Zo wist God de schuld volledig uit."
        },
        {
            vraag: "Paulus waarschuwt de Kolossenzen voor mensen die zich bezighouden met zelfvernedering en met een verkeerde vorm van aanbidding. Wat aanbaden zij?",
            antwoorden: ["Engelen", "De keizer", "De zon", "De tempel"],
            correct: "Engelen",
            bijbelplaats: "Kolossenzen 2:18"
        },
        {
            vraag: "Waarmee vergelijkt Paulus het beginnen van een nieuw leven met Christus?",
            antwoorden: ["Met het aantrekken van een nieuw mens", "Met het bouwen van een huis", "Met het planten van een boom", "Met het winnen van een wedstrijd"],
            correct: "Met het aantrekken van een nieuw mens",
            bijbelplaats: "Kolossenzen 3:10"
        },
        {
            vraag: "Paulus noemt allerlei verschillen tussen mensen: Griek of Jood, slaaf of vrij. Hoe vat hij samen wat in Christus het belangrijkste is?",
            antwoorden: ["Christus is alles, en in allen", "Wie bij Christus wil horen, moet eerst Jood worden", "Elk volk heeft zijn eigen god en zijn eigen weg", "Wie rijk en belangrijk is, telt bij God het meest"],
            correct: "Christus is alles, en in allen",
            bijbelplaats: "Kolossenzen 3:11"
        },
        {
            vraag: "Paulus zit gevangen terwijl hij deze brief schrijft. Aan het eind vraagt hij de Kolossenzen om voor hem te bidden. Waarvoor vraagt hij precies gebed?",
            antwoorden: ["Dat God een deur zou openen voor zijn boodschap", "Dat zijn bewakers vriendelijker zouden worden", "Dat hij gezond zou blijven", "Dat zijn brief veilig zou aankomen"],
            correct: "Dat God een deur zou openen voor zijn boodschap",
            bijbelplaats: "Kolossenzen 4:3",
            uitleg: "Je zou verwachten dat een gevangene bidt om vrij te komen. Paulus vraagt iets anders: een kans om over Christus te vertellen."
        },
        {
            vraag: "Paulus schrijft aan de Kolossenzen hoe de gelovigen met andere mensen moeten spreken. Hoe moet dat?",
            antwoorden: ["Met woorden vol genade, als het ware met zout gekruid", "Streng en hard, zodat mensen ontzag krijgen", "Zo weinig mogelijk, alleen als het echt moet", "Zo luid mogelijk, dan luisteren ze wel"],
            correct: "Met woorden vol genade, als het ware met zout gekruid",
            bijbelplaats: "Kolossenzen 4:5-6",
            uitleg: "Zout maakt eten lekker en zorgt dat het niet bederft. Zo horen je woorden te zijn: prettig om naar te luisteren, en zo dat ze een ander goeddoen."
        },
        {
            vraag: "Paulus richt de brief aan Filemon ook aan ene Archippus, en noemt hem een medestrijder. Diezelfde Archippus krijgt aan het eind van de brief aan de Kolossenzen een korte, dringende boodschap. Wat moet hij doen?",
            antwoorden: ["De taak afmaken die hij van de Heer gekregen heeft", "De brief voorlezen in de synagoge", "Onesimus begeleiden op zijn terugreis", "Paulus opzoeken in de gevangenis"],
            correct: "De taak afmaken die hij van de Heer gekregen heeft",
            bijbelplaats: "Filemon 2 · Kolossenzen 4:17"
        },
        {
            vraag: "Paulus had Onesimus makkelijk bij zich kunnen houden, want hij had veel aan hem. Toch stuurt hij hem terug, en hij wil niets beslissen zonder Filemon eerst te vragen. Waarom wil hij het Filemon eerst vragen?",
            antwoorden: ["Omdat het goede dat Filemon doet vrijwillig moet zijn, en niet gedwongen", "Omdat hij zelf niet wist wat het beste was", "Omdat hij bang was dat Filemon naar de rechter zou stappen", "Omdat hij bang was dat Filemon anders juist heel erg boos op hem zou worden"],
            correct: "Omdat het goede dat Filemon doet vrijwillig moet zijn, en niet gedwongen",
            bijbelplaats: "Filemon 14"
        },
        {
            vraag: "Onesimus was een tijd van Filemon gescheiden geweest. Paulus oppert voorzichtig dat daar misschien iets goeds uit voortkomt. Welk goeds zou daaruit kunnen voortkomen?",
            antwoorden: ["Dat Filemon hem nu voorgoed terugkrijgt, niet meer alleen als slaaf maar als geliefde broeder", "Dat Onesimus voortaan helemaal alleen kon leven", "Dat Filemon hem nooit meer hoefde te zien", "Dat Onesimus nu de grote stad Rome had gezien"],
            correct: "Dat Filemon hem nu voorgoed terugkrijgt, niet meer alleen als slaaf maar als geliefde broeder",
            bijbelplaats: "Filemon 15-16"
        },
        {
            vraag: "Paulus noemt dingen waarover niemand de Kolossenzen mag veroordelen: eten, drinken, feestdagen, \"nieuwe maan\" en sabbat. Wat was die nieuwe maan?",
            antwoorden: ["Het begin van een nieuwe maand, met een feest", "De nacht waarin het paaslam geslacht moest worden", "De laatste dag van het jaar", "De avond waarop de sabbat begon en het werk stopte"],
            correct: "Het begin van een nieuwe maand, met een feest",
            bijbelplaats: "Kolossenzen 2:16 · Numeri 10:10; 28:11",
            uitleg: "De Joodse kalender liep mee met de maan. Zodra de nieuwe maansikkel gezien werd, begon de maand, en dat werd gevierd met bazuingeschal en offers. Ook Pasen hangt nog steeds af van de maan, en valt daarom elk jaar op een andere datum."
        }
    ]
};

// Hebreeën — vragenpool (56 vragen: beginner 18, advanced 20, expert 18)
// Eerste boek van de Algemene brieven. Formaat gelijk aan de andere boeken:
// vragenData["Hebreeën"] met drie niveaus (beginner/advanced/expert).
vragenData["Hebreeën"] = {
    beginner: [
        {
            vraag: "In Hebreeën 11 staat een man die door zijn geloof een ark bouwde. Wie was dat?",
            antwoorden: ["Noach", "Mozes", "Abraham", "Henoch"],
            correct: "Noach",
            bijbelplaats: "Hebreeën 11:7"
        },
        {
            vraag: "Welke leider, die het volk Israël uit Egypte bracht, wordt in Hebreeën 11 geprezen om zijn geloof?",
            antwoorden: ["Mozes", "Jozua", "Elia", "Nehemia"],
            correct: "Mozes",
            bijbelplaats: "Hebreeën 11:24-27"
        },
        {
            vraag: "Hebreeën schrijft dat Jezus in alles op de proef gesteld is, net als wij. Wat is het grote verschil met ons?",
            antwoorden: ["Hij zondigde nooit", "Hij werd nooit echt verzocht", "Hij voelde geen pijn of verdriet", "Hij had het altijd makkelijk"],
            correct: "Hij zondigde nooit",
            bijbelplaats: "Hebreeën 4:15",
            uitleg: "Jezus weet dus hoe het voelt als iets moeilijk is, of als je in de verleiding komt om iets verkeerds te doen. Daarom begrijpt Hij ons als wij het moeilijk hebben."
        },
        {
            vraag: "Welke zoon van Adam bracht door zijn geloof een offer dat God aannam?",
            antwoorden: ["Abel", "Set", "Henoch", "Kaïn"],
            correct: "Abel",
            bijbelplaats: "Hebreeën 11:4"
        },
        {
            vraag: "Hoe noemt Hebreeën aan het slot van de brief Jezus, die door God uit de dood is teruggebracht?",
            antwoorden: ["De grote herder van de schapen", "De grote koning van de engelen", "De grote leraar van het volk", "De grote helper van de armen"],
            correct: "De grote herder van de schapen",
            bijbelplaats: "Hebreeën 13:20"
        },
        {
            vraag: "Aan het begin van Hebreeën staat waarvoor God de engelen eropuit stuurt. Waarvoor doet Hij dat?",
            antwoorden: ["Om de gelovigen te helpen", "Om over de mensen te heersen", "Om de sterren en de planeten te besturen", "Om zelf aanbeden te worden"],
            correct: "Om de gelovigen te helpen",
            bijbelplaats: "Hebreeën 1:14"
        },
        {
            vraag: "Welke koning van Israël wordt in Hebreeën 11 genoemd bij de geloofshelden?",
            antwoorden: ["David", "Saul", "Salomo", "Achab"],
            correct: "David",
            bijbelplaats: "Hebreeën 11:32"
        },
        {
            vraag: "Hebreeën begint met een beroemde zin: vroeger sprak God vele malen en op allerlei manieren tot de mensen door de profeten. Door wie spreekt Hij nu tot ons?",
            antwoorden: ["Door Zijn Zoon", "Door Zijn engelen", "Door de koningen van Israël", "Door de boeken van de wet"],
            correct: "Door Zijn Zoon",
            bijbelplaats: "Hebreeën 1:1-2"
        },
        {
            vraag: "Hebreeën schrijft dat Jezus altijd bij God leeft. Wat doet Hij daar steeds voor ons?",
            antwoorden: ["Hij pleit voor ons bij God", "Hij houdt onze fouten bij op een lijst", "Hij wacht tot wij het zelf oplossen", "Hij laat het oordeel over aan de engelen"],
            correct: "Hij pleit voor ons bij God",
            bijbelplaats: "Hebreeën 7:25"
        },
        {
            vraag: "Hebreeën zegt dat we door geloof begrijpen dat de hele wereld is ontstaan. Waardoor is alles gemaakt?",
            antwoorden: ["Door het woord van God", "Door een grote knal", "Door de zon", "Door toeval"],
            correct: "Door het woord van God",
            bijbelplaats: "Hebreeën 11:3"
        },
        {
            vraag: "Waar moeten de gelovigen in de brief aan de Hebreeën met iedereen naar streven?",
            antwoorden: ["Naar vrede", "Naar hun eigen gelijk", "Naar de hoogste plaats", "Naar een eigen huis in Jeruzalem"],
            correct: "Naar vrede",
            bijbelplaats: "Hebreeën 12:14"
        },
        {
            vraag: "Hebreeën noemt iets wat God nooit zal vergeten. Wat is dat?",
            antwoorden: ["Het goede dat je uit liefde voor God voor anderen doet", "Elke keer dat je een fout maakte", "Hoeveel je van anderen hebt gekregen", "Hoe vaak je gelijk had"],
            correct: "Het goede dat je uit liefde voor God voor anderen doet",
            bijbelplaats: "Hebreeën 6:10"
        },
        {
            vraag: "Hebreeën schrijft wat God doet met de zonden die Hij vergeeft. Wat doet Hij ermee?",
            antwoorden: ["Hij denkt er niet meer aan", "Hij bewaart ze voor later", "Hij vertelt ze aan anderen", "Hij straft ze alsnog een beetje"],
            correct: "Hij denkt er niet meer aan",
            bijbelplaats: "Hebreeën 10:17 · Jeremia 31:34",
            uitleg: "Hebreeën haalt hier een belofte aan van de profeet Jeremia. Wat God vergeeft, houdt Hij je niet meer voor: het is echt voorbij."
        },
        {
            vraag: "Hebreeën schrijft dat er voor het volk van God nog iets overblijft. Wat is dat?",
            antwoorden: ["Een rust die God heeft beloofd", "Een nieuw land aan de andere kant van de zee", "Een leven zonder moeite hier op aarde", "Een plek alleen voor de sterksten"],
            correct: "Een rust die God heeft beloofd",
            bijbelplaats: "Hebreeën 4:4, 9",
            uitleg: "Hebreeën gebruikt hier een woord dat aan de sabbat doet denken. Zoals God rustte na de schepping, zo belooft Hij Zijn volk een rust bij Hem."
        },
        {
            vraag: "Hebreeën geeft een mooie belofte van God aan de gelovigen. Wat belooft God?",
            antwoorden: ["Ik zal je nooit in de steek laten", "Ik zal je nooit laten werken", "Ik zal je altijd je zin geven", "Ik zal je nooit iets vragen"],
            correct: "Ik zal je nooit in de steek laten",
            bijbelplaats: "Hebreeën 13:5 · Jozua 1:5",
            uitleg: "Dezelfde belofte deed God aan Jozua, toen die het volk het beloofde land in moest leiden. Hebreeën laat zien: die belofte geldt ook voor jou."
        },
        {
            vraag: "Wat hebben de gelovigen nodig, zodat ze ontvangen wat God beloofd heeft?",
            antwoorden: ["Blijven volhouden", "Nooit meer een fout maken", "Precies alle regels kennen", "Zelf sterk genoeg zijn"],
            correct: "Blijven volhouden",
            bijbelplaats: "Hebreeën 10:36"
        },
        {
            vraag: "Hebreeën noemt iets waarzonder het onmogelijk is God te behagen. Wat is dat?",
            antwoorden: ["Geloof", "Een goede afkomst", "Kracht", "Wijsheid"],
            correct: "Geloof",
            bijbelplaats: "Hebreeën 11:6"
        },
        {
            vraag: "Welke sterke man, die zijn kracht van God kreeg, wordt in Hebreeën 11 genoemd als voorbeeld van geloof?",
            antwoorden: ["Simson", "Goliat", "Absalom", "Nimrod"],
            correct: "Simson",
            bijbelplaats: "Hebreeën 11:32"
        }
    ],
    advanced: [
        {
            vraag: "De brief aan de Hebreeën vergelijkt Jezus met de man die één keer per jaar het allerheiligste binnenging om daar te offeren voor zichzelf en voor het volk. Welke titel geeft de brief Hem daarom?",
            antwoorden: ["Hogepriester", "Leviet", "Schriftgeleerde", "Tempelwachter"],
            correct: "Hogepriester",
            bijbelplaats: "Hebreeën 4:14; 9:7"
        },
        {
            vraag: "Door het geloof vielen de muren van een stad om nadat het volk er zeven dagen omheen was getrokken. Welke stad was dat?",
            antwoorden: ["Jericho", "Jeruzalem", "Babylon", "Nineve"],
            correct: "Jericho",
            bijbelplaats: "Hebreeën 11:30"
        },
        {
            vraag: "Hebreeën zegt: \"Jezus Christus is gisteren en vandaag dezelfde en tot in eeuwigheid.\" Wat betekent dat?",
            antwoorden: ["Hij verandert nooit", "Hij komt elke dag terug", "Hij was er pas vanaf Kerst", "Hij is anders voor elk volk"],
            correct: "Hij verandert nooit",
            bijbelplaats: "Hebreeën 13:8"
        },
        {
            vraag: "Hebreeën vergelijkt het geloofsleven met een wedloop. Naar wie moeten we blijven kijken terwijl we de wedstrijd lopen?",
            antwoorden: ["Jezus", "Mozes", "De engelen", "Onszelf"],
            correct: "Jezus",
            bijbelplaats: "Hebreeën 12:1-2"
        },
        {
            vraag: "Hebreeën roept op om gastvrij te zijn voor vreemdelingen, en geeft daar een bijzondere reden bij. Welke reden noemt de brief?",
            antwoorden: ["Sommige mensen hebben zonder het te weten engelen ontvangen", "Sommige mensen hebben zonder het te weten een profeet ontvangen", "Sommige mensen hebben zonder het te weten een koning ontvangen", "Sommige mensen hebben zonder het te weten hun eigen familie ontvangen"],
            correct: "Sommige mensen hebben zonder het te weten engelen ontvangen",
            bijbelplaats: "Hebreeën 13:2 · Genesis 18:1-8",
            uitleg: "Hebreeën denkt hier aan Abraham. Hij ontving drie onbekende mannen bij zijn tent en gaf hun te eten. Het bleken hemelse bezoekers te zijn."
        },
        {
            vraag: "God voedt ons uit liefde op. Met wie vergelijkt Hebreeën dat?",
            antwoorden: ["Met een vader die zijn kind opvoedt", "Met een koning die zijn volk regeert", "Met een baas die zijn werknemers aanstuurt", "Met een rechter die vonnis wijst"],
            correct: "Met een vader die zijn kind opvoedt",
            bijbelplaats: "Hebreeën 12:6-7"
        },
        {
            vraag: "Waarmee vergelijkt Hebreeën het woord van God, omdat het scherp is en diep in je hart kan kijken?",
            antwoorden: ["Een tweesnijdend zwaard", "Een vergrootglas waarmee je alles van dichtbij ziet", "Een weegschaal die alles precies afweegt", "Een sleutel die elke deur opent"],
            correct: "Een tweesnijdend zwaard",
            bijbelplaats: "Hebreeën 4:12",
            uitleg: "Een tweesnijdend zwaard is aan beide kanten scherp. Zo dringt Gods woord diep door in je hart: het laat zien wat je echt denkt en wilt."
        },
        {
            vraag: "In Hebreeën 11 staan veel bekende mensen uit de Bijbel op een rij, die iets met elkaar gemeen hadden. Wat hadden zij gemeen?",
            antwoorden: ["Ze vertrouwden op God, ook zonder alles te zien", "Ze hadden nooit getwijfeld", "Ze kregen allemaal al op aarde wat beloofd was", "Ze waren allemaal belangrijke leiders"],
            correct: "Ze vertrouwden op God, ook zonder alles te zien",
            bijbelplaats: "Hebreeën 11:1"
        },
        {
            vraag: "Door het geloof trok het volk dwars door een zee, alsof het droog land was. Welke zee was dat?",
            antwoorden: ["De Rode Zee", "De Dode Zee", "Het meer van Galilea", "De Middellandse Zee"],
            correct: "De Rode Zee",
            bijbelplaats: "Hebreeën 11:29"
        },
        {
            vraag: "Hebreeën spoort de gelovigen aan om elkaar aan te moedigen tot liefde en goede daden. Wat moeten zij daarvoor blijven doen?",
            antwoorden: ["Blijven samenkomen met de andere gelovigen", "Elke dag alleen thuis blijven bidden", "Elkaar brieven blijven schrijven", "Elk jaar naar Jeruzalem blijven reizen"],
            correct: "Blijven samenkomen met de andere gelovigen",
            bijbelplaats: "Hebreeën 10:24-25"
        },
        {
            vraag: "Hebreeën vertelt waar Jezus ging zitten, nadat Hij Zijn werk had volbracht. Waar was dat?",
            antwoorden: ["Aan de rechterhand van God", "Aan de linkerhand van God", "Aan de voeten van God", "Voor de troon van God"],
            correct: "Aan de rechterhand van God",
            bijbelplaats: "Hebreeën 10:11-12",
            uitleg: "In de tempel stonden de priesters elke dag opnieuw te offeren. Jezus ging zitten, want Zijn werk was klaar. De plaats aan de rechterhand was bovendien de ereplaats naast de koning."
        },
        {
            vraag: "Hebreeën vertelt dat Mozes ervoor koos om slecht behandeld te worden samen met Gods volk. Wat vond hij belangrijker dan alle schatten van Egypte?",
            antwoorden: ["Bij Gods volk horen, ook al werd hij daarom vernederd", "Zelf veilig blijven, ver van alle gevaar", "Een goede opleiding krijgen aan het hof", "Later zelf koning van Egypte worden"],
            correct: "Bij Gods volk horen, ook al werd hij daarom vernederd",
            bijbelplaats: "Hebreeën 11:25-26"
        },
        {
            vraag: "Hebreeën vergelijkt Jezus met de engelen, met Mozes en met de priesters en hun offers. Wat wil de brief daarmee vooral laten zien?",
            antwoorden: ["Dat Jezus boven hen allemaal uitgaat", "Dat Jezus minder belangrijk is dan de engelen", "Dat Jezus alleen gekomen is om nieuwe regels te geven", "Dat de oude offers belangrijker zijn dan Jezus"],
            correct: "Dat Jezus boven hen allemaal uitgaat",
            bijbelplaats: "Hebreeën 1:4; 3:3; 7:22-28"
        },
        {
            vraag: "Hebreeën noemt Jezus degene die ons geloof begint. Wat doet Hij er volgens dezelfde zin nog meer mee?",
            antwoorden: ["Hij voltooit het ook", "Hij beproeft het ook", "Hij beschermt het ook", "Hij beloont het ook"],
            correct: "Hij voltooit het ook",
            bijbelplaats: "Hebreeën 12:2"
        },
        {
            vraag: "Hebreeën zegt: leef mee met wie het zwaar hebben, alsof je zelf in hun plaats zit. Aan wie moeten de gelovigen dan speciaal denken?",
            antwoorden: ["Aan mensen die gevangenzitten en slecht behandeld worden", "Aan de vissers die 's nachts op het meer werken", "Aan de rijke kooplieden in de haven", "Aan mensen die ver weg op reis zijn"],
            correct: "Aan mensen die gevangenzitten en slecht behandeld worden",
            bijbelplaats: "Hebreeën 13:3"
        },
        {
            vraag: "Jezus werd mens en stierf. Waarvan bevrijdde Hij de mensen, die daardoor hun leven lang als slaven leefden?",
            antwoorden: ["Van de angst voor de dood", "Van de armoede waarin zij leefden", "Van de wetten van de Romeinen", "Van het zware werk dat zij moesten doen"],
            correct: "Van de angst voor de dood",
            bijbelplaats: "Hebreeën 2:14-15"
        },
        {
            vraag: "Hebreeën spreekt over een ander soort offer dat gelovigen God kunnen brengen: een \"lofoffer\". Waaruit bestaat dat?",
            antwoorden: ["Uit woorden waarmee we Gods naam prijzen en belijden", "Uit een dier dat op het altaar wordt gebracht", "Uit een mand met de eerste vruchten van de oogst", "Uit veertig dagen vasten zonder eten of drinken"],
            correct: "Uit woorden waarmee we Gods naam prijzen en belijden",
            bijbelplaats: "Hebreeën 13:15"
        },
        {
            vraag: "Welke man vertrok door zijn geloof naar een land dat God hem zou wijzen, zonder te weten waar hij heen ging?",
            antwoorden: ["Abraham", "Jakob", "Jozef", "David"],
            correct: "Abraham",
            bijbelplaats: "Hebreeën 11:8"
        },
        {
            vraag: "De ouders van een baby verborgen hem drie maanden lang, omdat ze niet bang waren voor het bevel van de koning. Welke baby werd op die manier gered?",
            antwoorden: ["Mozes", "Samuël", "Isaak", "Johannes"],
            correct: "Mozes",
            bijbelplaats: "Hebreeën 11:23"
        },
        {
            vraag: "Hebreeën schrijft dat we naar God toe mogen gaan om hulp te krijgen wanneer we die nodig hebben. Hoe mogen we bij Hem komen?",
            antwoorden: ["Vrijmoedig en vol vertrouwen", "Alleen als we nooit fouten maken", "Alleen één keer per jaar", "Alleen als je priester bent"],
            correct: "Vrijmoedig en vol vertrouwen",
            bijbelplaats: "Hebreeën 4:16",
            uitleg: "In de tempel mocht alleen de hogepriester bij God komen in het allerheiligste, en dat maar één keer per jaar. Door Jezus mag iedereen altijd bij God komen."
        }
    ],
    expert: [
        {
            vraag: "Hebreeën geeft een beroemde omschrijving van geloof. Waar gaat geloof volgens die omschrijving over?",
            antwoorden: ["Over zeker zijn van wat je hoopt en niet ziet", "Over zeker zijn van wat je met eigen ogen gezien hebt", "Over hopen dat het toevallig goed afloopt", "Over nooit meer vragen durven stellen"],
            correct: "Over zeker zijn van wat je hoopt en niet ziet",
            bijbelplaats: "Hebreeën 11:1"
        },
        {
            vraag: "Het eerste hoofdstuk van Hebreeën citeert een hele reeks teksten uit het Oude Testament om te bewijzen dat Jezus hoger staat dan één bepaalde groep. Met welke groep vergelijkt de brief Hem daar?",
            antwoorden: ["Met de engelen", "Met de profeten", "Met de hogepriesters", "Met de koningen van Israël"],
            correct: "Met de engelen",
            bijbelplaats: "Hebreeën 1:4"
        },
        {
            vraag: "Jezus wordt hogepriester genoemd \"naar de orde van\" een geheimzinnige koning-priester uit de tijd van Abraham. Hoe heet hij?",
            antwoorden: ["Melchisedek", "Aäron", "Levi", "Henoch"],
            correct: "Melchisedek",
            bijbelplaats: "Hebreeën 7:1-3, 17 · Psalm 110:4",
            uitleg: "Melchisedek komt in het Oude Testament maar in één klein verhaal voor: hij is koning van Salem én priester, en hij zegent Abraham (Genesis 14:18-20). Later noemt Psalm 110 hem nog één keer: daar staat dat iemand voor altijd priester zal zijn, net als Melchisedek. Die psalm haalt Hebreeën aan voor Jezus. Over de afkomst en familie van Melchisedek vertelt de Bijbel niets, en juist dat valt de schrijver van Hebreeën op: Melchisedek hoort niet bij de priesterfamilie van Levi. \"Naar de orde van Melchisedek\" betekent dan ook: van dezelfde soort als hij. Jezus is dus priester op een heel andere manier dan de priesters in de tempel."
        },
        {
            vraag: "Over welke man zegt Hebreeën dat hij door zijn geloof de dood niet zag, maar door God werd weggenomen?",
            antwoorden: ["Henoch", "Noach", "Mozes", "Abel"],
            correct: "Henoch",
            bijbelplaats: "Hebreeën 11:5"
        },
        {
            vraag: "Welke vrouw in Jericho werd geprezen omdat ze door haar geloof de verkenners vriendelijk ontving?",
            antwoorden: ["Rachab", "Ruth", "Sara", "Mirjam"],
            correct: "Rachab",
            bijbelplaats: "Hebreeën 11:31"
        },
        {
            vraag: "Wat is bijzonder aan de brief aan de Hebreeën?",
            antwoorden: ["Hij noemt nergens wie hem geschreven heeft", "Hij is het kortste Bijbelboek", "Hij noemt Jezus nergens", "Het is de langste brief uit de Bijbel"],
            correct: "Hij noemt nergens wie hem geschreven heeft",
            bijbelplaats: "algemeen",
            uitleg: "In veel oude bijbels heet hij \"de brief van Paulus aan de Hebreeën\". Toch stond dat al in de eerste eeuwen niet vast: sommigen dachten aan Barnabas, Lucas of Clemens van Rome. De kerkvader Origenes schreef: wie de brief geschreven heeft, weet alleen God."
        },
        {
            vraag: "Waarmee vergelijkt Hebreeën de hoop die wij hebben, omdat die ons stevig vasthoudt zodat we niet wegdrijven?",
            antwoorden: ["Een anker", "Een ketting", "Een muur", "Een berg"],
            correct: "Een anker",
            bijbelplaats: "Hebreeën 6:19",
            uitleg: "Een anker houdt een schip op zijn plaats, ook als het stormt. Voor de eerste christenen werd het anker daarom een geliefd teken van hoop. Je vindt het nog op oude graven in de catacomben van Rome."
        },
        {
            vraag: "Hebreeën 11 noemt een vrouw die op hoge leeftijd nog een kind kreeg, omdat God Zijn belofte hield. Wie was dat?",
            antwoorden: ["Sara", "Rachab", "Ruth", "Mirjam"],
            correct: "Sara",
            bijbelplaats: "Hebreeën 11:11",
            uitleg: "Abraham en Sara waren allebei al heel oud. Toch vertrouwden ze erop dat God Zijn belofte zou houden, en zo werd hun zoon Isaak geboren. Abraham is in Hebreeën 11 het grote voorbeeld van geloof."
        },
        {
            vraag: "De brief zelf noemt niet aan wie hij geschreven is. Waarom past de latere titel \"Aan de Hebreeën\" goed bij de inhoud?",
            antwoorden: ["Omdat de brief heel uitgebreid spreekt over de Joodse Schriften, priesters, offers en het verbond", "Omdat alle personen in de brief Hebreeuws spreken", "Omdat de brief in Jeruzalem is gevonden", "Omdat de schrijver zichzelf \"de Hebreeër\" noemt"],
            correct: "Omdat de brief heel uitgebreid spreekt over de Joodse Schriften, priesters, offers en het verbond",
            bijbelplaats: "algemeen · Hebreeën 7-10"
        },
        {
            vraag: "Hebreeën zegt dat goeddoen en delen met anderen voor God iets bijzonders zijn. Hoe noemt de brief ze?",
            antwoorden: ["Een offer waar God vreugde aan heeft", "Een gebed dat Hij altijd verhoort", "Een teken van Zijn verbond", "Een manier om indruk te maken op anderen"],
            correct: "Een offer waar God vreugde aan heeft",
            bijbelplaats: "Hebreeën 13:16"
        },
        {
            vraag: "Hebreeën geeft een reden om ergens stevig aan vast te houden: God houdt Zich aan wat Hij beloofd heeft. Waaraan moeten de gelovigen daarom vasthouden?",
            antwoorden: ["Aan de hoop die zij hebben uitgesproken", "Aan de regels die zij hebben geleerd", "Aan de leiders die zij hebben gekozen", "Aan de plannen die zij hebben gemaakt"],
            correct: "Aan de hoop die zij hebben uitgesproken",
            bijbelplaats: "Hebreeën 10:23"
        },
        {
            vraag: "Hebreeën vergelijkt het werk van Jezus telkens met wat er gebeurde in \"de tent\". Wat was dat voor tent?",
            antwoorden: ["Een heiligdom dat het volk door de woestijn meedroeg", "De tent waarin de hogepriester woonde, naast de tempel", "Een tent op het tempelplein waar de offerdieren stonden", "De tent waarin Abraham God ontmoette bij de eiken"],
            correct: "Een heiligdom dat het volk door de woestijn meedroeg",
            bijbelplaats: "Hebreeën 9:2",
            uitleg: "Eeuwen vóór de tempel van Salomo was dit het heiligdom van Israël, ook wel \"de tent van de ontmoeting\" genoemd: hier woonde God te midden van Zijn volk en brachten de priesters de offers. Je kon de tent uit elkaar halen, meedragen en weer opbouwen. Hebreeën gebruikt de tent, de priesters en de offers om uit te leggen wat Jezus heeft gedaan en waarom Zijn offer zo bijzonder is."
        },
        {
            vraag: "De brief aan de Hebreeën noemt de dag waarop de hogepriester één keer per jaar het allerheiligste binnenging. Welke dag was dat?",
            antwoorden: ["De Grote Verzoendag, de enige dag waarop dat mocht", "Het Pesachfeest, aan het begin van het voorjaar", "De eerste dag van elke maand", "Elke sabbat, na de ochtenddienst"],
            correct: "De Grote Verzoendag, de enige dag waarop dat mocht",
            bijbelplaats: "Hebreeën 9:7 · Leviticus 16:2-22; 23:27",
            uitleg: "De Grote Verzoendag, in het Hebreeuws Jom Kipoer, was de belangrijkste vastendag van het jaar. Op die ene dag ging de hogepriester het allerheiligste binnen, de ruimte achter het voorhangsel waar verder niemand mocht komen. Daar bracht hij het bloed van een offer, voor zijn eigen zonden en die van het volk. Dat klinkt vreemd, maar in de Bijbel staat bloed voor het leven: er werd een leven gegeven, zodat de zonden vergeven konden worden. Daarna werd een andere bok levend de woestijn in gestuurd, symbolisch beladen met de zonden van het volk — daar komt het beeld van de zondebok vandaan. Hebreeën vergelijkt dit jaarlijkse ritueel met Jezus: wat de hogepriester ieder jaar opnieuw deed, heeft Jezus met Zijn offer eens en voorgoed volbracht."
        },
        {
            vraag: "Hebreeën schrijft hoe vaak Jezus Zichzelf moest offeren om de zonden weg te nemen. Hoe vaak was dat?",
            antwoorden: ["Eén keer, voor altijd", "Elk jaar opnieuw", "Elke dag", "Elke sabbat"],
            correct: "Eén keer, voor altijd",
            bijbelplaats: "Hebreeën 9:28; 10:10"
        },
        {
            vraag: "Hebreeën noemt Jezus de middelaar tussen God en de mensen. Van welk verbond is Hij de middelaar?",
            antwoorden: ["Van een nieuw verbond", "Van het oude verbond met Mozes", "Van een verbond dat maar tijdelijk geldt", "Van het verbond dat God met Noach sloot"],
            correct: "Van een nieuw verbond",
            bijbelplaats: "Hebreeën 9:15",
            uitleg: "Een middelaar is iemand die tussen twee partijen in staat en hen weer bij elkaar brengt, zoals iemand die bemiddelt als er ruzie is. Hebreeën zegt dat Jezus dat doet tussen God en de mensen."
        },
        {
            vraag: "Hebreeën zegt dat de geloofsgetuigen die ons zijn voorgegaan ons omringen. Met welk beeld beschrijft de Griekse tekst die grote groep?",
            antwoorden: ["Een wolk", "Een zee", "Een leger", "Een rij"],
            correct: "Een wolk",
            bijbelplaats: "Hebreeën 12:1",
            uitleg: "Het Griekse woord voor \"wolk\" werd ook beeldend gebruikt voor een heel grote menigte, ongeveer zoals wij spreken van \"een zee van mensen\". Daarom staat er in de ene vertaling \"een wolk van getuigen\" en in de andere \"een menigte geloofsgetuigen\". Bedoeld zijn de gelovigen uit hoofdstuk 11, zoals Abraham, Sara, Mozes en Rachab. Hun voorbeeld moedigt ons aan om zelf ook vol te houden."
        },
        {
            vraag: "Abraham was bereid Isaak te offeren. Waarom kon hij toch blijven vertrouwen op Gods belofte?",
            antwoorden: ["Hij geloofde dat God Isaak zelfs uit de dood kon opwekken", "Hij dacht dat God zijn belofte ook via Ismaël kon nakomen", "Hij dacht dat Sara daarna nog een zoon zou krijgen", "Hij verwachtte dat Isaak zelf zou kunnen ontsnappen"],
            correct: "Hij geloofde dat God Isaak zelfs uit de dood kon opwekken",
            bijbelplaats: "Hebreeën 11:17-19",
            uitleg: "Hebreeën voegt eraan toe: zo kreeg Abraham Isaak als het ware uit de dood terug. Veel christenen zien daarin al een vooruitwijzing naar de opstanding van Jezus."
        },
        {
            vraag: "De schrijver van de brief aan de Hebreeën zegt dat zijn lezers nog melk nodig hebben in plaats van vast voedsel. Wat bedoelt hij?",
            antwoorden: ["Ze kennen alleen de eenvoudigste dingen van het geloof en zijn nog niet verder gekomen", "Ze eten te weinig en zijn daardoor te zwak om te reizen", "Ze zijn nog jong van jaren en mogen nog niet meedoen aan de maaltijd", "Ze houden zich aan de spijswetten en eten geen vlees"],
            correct: "Ze kennen alleen de eenvoudigste dingen van het geloof en zijn nog niet verder gekomen",
            bijbelplaats: "Hebreeën 5:12-14"
        }
    ]
};

// Jakobus — vragenpool (36 vragen: beginner 11, advanced 13, expert 12)
// Algemene brieven. Formaat gelijk aan de andere boeken: vragenData["Jakobus"]
// met drie niveaus (beginner/advanced/expert).
vragenData["Jakobus"] = {
    beginner: [
        {
            vraag: "Jakobus schrijft over elke goede gave. Waar komt die vandaan?",
            antwoorden: ["Van God, uit de hemel", "Van de koning", "Uit de zee", "Van jezelf"],
            correct: "Van God, uit de hemel",
            bijbelplaats: "Jakobus 1:17",
            uitleg: "Jakobus noemt God de Vader van de lichten: Hij maakte de zon, de maan en de sterren. Maar anders dan die lichten, die opkomen en ondergaan, verandert God nooit."
        },
        {
            vraag: "Jakobus vergelijkt de tong met iets heel kleins dat een groot schip van richting verandert. Wat is dat?",
            antwoorden: ["Het roer", "Het anker", "De mast", "Het zeil"],
            correct: "Het roer",
            bijbelplaats: "Jakobus 3:4",
            uitleg: "Een schip is enorm en het roer is klein. Toch bepaalt dat kleine stukje hout waar het hele schip naartoe gaat. Zo is het ook met je tong: een klein onderdeel van je lichaam, en toch kunnen je woorden een gesprek, een vriendschap of een hele dag de goede of de verkeerde kant op sturen."
        },
        {
            vraag: "Jakobus zegt: kom dicht bij God. Wat gebeurt er dan?",
            antwoorden: ["Dan komt God dicht bij jou", "Dan wacht God tot je alles goed doet", "Dan stuurt God een engel naar je toe", "Dan zul je God eindelijk kunnen zien"],
            correct: "Dan komt God dicht bij jou",
            bijbelplaats: "Jakobus 4:8"
        },
        {
            vraag: "Wat zegt Jakobus over hoe we over andere mensen moeten praten?",
            antwoorden: ["Spreek geen kwaad over elkaar", "Zeg altijd precies wat je van iemand vindt", "Wijs elkaar streng op elke fout", "Praat liever helemaal niet over anderen"],
            correct: "Spreek geen kwaad over elkaar",
            bijbelplaats: "Jakobus 4:11"
        },
        {
            vraag: "Jakobus schrijft wat je moet doen als je ziek bent. Wat is dat?",
            antwoorden: ["De oudsten laten komen, om voor je te bidden en je met olie te zalven", "Het stil voor jezelf houden, zodat niemand zich zorgen om je maakt", "Alleen proberen ziek te zijn als je naar school moet", "Naar de tempel in Jeruzalem reizen om te offeren"],
            correct: "De oudsten laten komen, om voor je te bidden en je met olie te zalven",
            bijbelplaats: "Jakobus 5:14",
            uitleg: "De oudsten waren de leiders van de gelovigen. In de katholieke en de orthodoxe kerk is dit vers de basis van de ziekenzalving. Ook in veel andere kerken wordt voor zieken gebeden, en soms worden ze met olie gezalfd."
        },
        {
            vraag: "Jakobus zegt: laat je \"ja\" gewoon \"ja\" zijn en je \"nee\" gewoon \"nee\". Wat bedoelt hij daarmee?",
            antwoorden: ["Wees eerlijk en betrouwbaar", "Praat zo veel mogelijk", "Beloof altijd van alles", "Zeg liever helemaal niets"],
            correct: "Wees eerlijk en betrouwbaar",
            bijbelplaats: "Jakobus 5:12 · Matteüs 5:37",
            uitleg: "Jezus zei bijna precies hetzelfde in de Bergrede. Wie eerlijk is, hoeft niet te zweren om geloofd te worden."
        },
        {
            vraag: "Wat zegt Jakobus dat gelovigen voor elkaar moeten doen?",
            antwoorden: ["Voor elkaar bidden", "Elkaar negeren", "Elkaar bevelen geven", "Elkaar met rust laten"],
            correct: "Voor elkaar bidden",
            bijbelplaats: "Jakobus 5:16"
        },
        {
            vraag: "Jakobus schrijft over iemand die bij God vandaan loopt en het goede pad verlaat. Wat moet je dan proberen te doen?",
            antwoorden: ["Die persoon vol liefde weer terugbrengen", "Die persoon voorgoed wegsturen", "Net doen of je niets ziet", "Elke keer flink in discussie gaan"],
            correct: "Die persoon vol liefde weer terugbrengen",
            bijbelplaats: "Jakobus 5:19-20"
        },
        {
            vraag: "Jakobus zegt dat we nederig voor God moeten zijn. Wat zal God dan doen?",
            antwoorden: ["Hij zal je verhogen", "Hij zal je met rust laten", "Hij zal je vergeten", "Hij zal je steeds verder naar beneden halen"],
            correct: "Hij zal je verhogen",
            bijbelplaats: "Jakobus 4:10"
        },
        {
            vraag: "Jakobus zegt tegen de gelovigen: wees geduldig en verlies de moed niet, want iemand zal terugkomen. Op wiens komst moeten zij wachten?",
            antwoorden: ["De Heer", "De keizer", "De profeet", "De leraar"],
            correct: "De Heer",
            bijbelplaats: "Jakobus 5:7-8"
        },
        {
            vraag: "Jakobus roept de gelovigen op om geduldig te zijn. Waarmee vergelijkt hij dat geduld?",
            antwoorden: ["Met een boer die wacht op zijn oogst", "Met een soldaat die wacht op bevel", "Met een dienaar die wacht op zijn loon", "Met een reiziger die wacht op mooi weer"],
            correct: "Met een boer die wacht op zijn oogst",
            bijbelplaats: "Jakobus 5:7"
        }
    ],
    advanced: [
        {
            vraag: "Hoe noemt Jakobus een geloof waar geen enkele daad uit voortkomt?",
            antwoorden: ["Dood", "Zwak", "Koud", "Klein"],
            correct: "Dood",
            bijbelplaats: "Jakobus 2:17, 26 · Efeziërs 2:8-9 · Galaten 5:6",
            uitleg: "Paulus schrijft dat je niet door je eigen daden gered wordt, maar door geloof. Spreekt Jakobus hem tegen? Nee: Jakobus bedoelt dat echt geloof altijd te zien is in wat je doet. Paulus zegt het zelf ook: het gaat om geloof dat werkt door de liefde."
        },
        {
            vraag: "Jakobus geeft drie adviezen op een rij: wees langzaam om te spreken, langzaam om boos te worden — en waar moet je juist snel in zijn?",
            antwoorden: ["Luisteren", "Vergeven", "Antwoorden", "Helpen"],
            correct: "Luisteren",
            bijbelplaats: "Jakobus 1:19"
        },
        {
            vraag: "Jakobus schrijft wat je moet doen als je wijsheid nodig hebt. Wat is dat?",
            antwoorden: ["God erom vragen, want Hij geeft het graag", "Wachten tot je ouder en ervarener bent", "Zorgen dat je eerst genoeg geleerd hebt", "Alleen op je eigen verstand vertrouwen"],
            correct: "God erom vragen, want Hij geeft het graag",
            bijbelplaats: "Jakobus 1:5"
        },
        {
            vraag: "Jakobus waarschuwt: behandel een rijke bezoeker niet beter dan een arme. Welke fout maak je dan?",
            antwoorden: ["Je bent partijdig en trekt mensen voor", "Je bent te gastvrij voor mensen die je niet kent", "Je vergeet om je gasten iets te drinken aan te bieden", "Je bent te vrijgevig met wat je hebt"],
            correct: "Je bent partijdig en trekt mensen voor",
            bijbelplaats: "Jakobus 2:1-4"
        },
        {
            vraag: "Jakobus vergelijkt iemand die Gods woord wel hoort maar er niets mee doet, met een man die in de spiegel kijkt. Wat gebeurt er met die man zodra hij weer weggaat?",
            antwoorden: ["Hij vergeet meteen hoe hij eruitzag", "Hij is tevreden over wat hij zag", "Hij kijkt nog één keer om", "Hij poetst de spiegel schoon"],
            correct: "Hij vergeet meteen hoe hij eruitzag",
            bijbelplaats: "Jakobus 1:23-24"
        },
        {
            vraag: "Jakobus zegt: stel je onder Gods leiding. Wat moet je met de duivel doen, zodat die van je wegvlucht?",
            antwoorden: ["Hem weerstaan", "Hem overschreeuwen", "Hem negeren", "Hem uitdagen en bespotten"],
            correct: "Hem weerstaan",
            bijbelplaats: "Jakobus 4:7",
            uitleg: "Weerstaan betekent: stevig blijven staan en niet meegaan met het kwaad. Je hoeft de duivel niet zelf te verslaan. Let ook op de volgorde in het vers: eerst stel je je onder Gods leiding, daarna houd je stand. Dan belooft Jakobus dat de duivel van je wegvlucht."
        },
        {
            vraag: "Welke man uit het Oude Testament noemt Jakobus als voorbeeld van iemand die in groot lijden geduldig bleef?",
            antwoorden: ["Job", "Mozes", "David", "Jona"],
            correct: "Job",
            bijbelplaats: "Jakobus 5:11"
        },
        {
            vraag: "Jakobus zegt dat iemand die God iets vraagt maar intussen blijft twijfelen, op iets uit de natuur lijkt. Waarmee vergelijkt hij zo iemand?",
            antwoorden: ["Met een golf die de wind heen en weer gooit", "Met rook die door de wind wordt meegevoerd", "Met een blad dat van een boom valt", "Met zand dat door je vingers glijdt"],
            correct: "Met een golf die de wind heen en weer gooit",
            bijbelplaats: "Jakobus 1:6"
        },
        {
            vraag: "Jakobus schrijft dat God Zijn genade geeft aan een bepaald soort mensen. Wat voor mensen zijn dat?",
            antwoorden: ["Aan mensen die nederig zijn", "Aan mensen die trots zijn", "Aan mensen die sterk zijn", "Aan mensen die veel weten"],
            correct: "Aan mensen die nederig zijn",
            bijbelplaats: "Jakobus 4:6 · Spreuken 3:34 · 1 Petrus 5:5",
            uitleg: "Jakobus haalt hier het boek Spreuken aan: de nederigen geeft God genade. Ook Petrus gebruikt die woorden in zijn eerste brief."
        },
        {
            vraag: "Jakobus noemt een rijtje eigenschappen van de wijsheid die van God komt. Welke eigenschap noemt hij als eerste?",
            antwoorden: ["Zuiver", "Vredelievend", "Barmhartig", "Onpartijdig"],
            correct: "Zuiver",
            bijbelplaats: "Jakobus 3:17",
            uitleg: "Jakobus noemt als eerste eigenschap van de wijsheid van God dat zij zuiver is. Het Griekse woord hagnos betekent rein of zuiver; welk van de twee er in jouw bijbel staat, hangt van de vertaling af. Daarna noemt hij onder andere vredelievendheid, mildheid, ontferming en onpartijdigheid."
        },
        {
            vraag: "Jakobus vraagt: ben je wijs? Waaraan moet dat te zien zijn?",
            antwoorden: ["Aan hoe je leeft: goede daden, vriendelijk en zonder hoogmoed", "Aan dat je in elk gesprek je gelijk haalt", "Aan dat je anderen op hun fouten wijst", "Aan hoeveel mensen jouw wijze raad komen vragen"],
            correct: "Aan hoe je leeft: goede daden, vriendelijk en zonder hoogmoed",
            bijbelplaats: "Jakobus 3:13"
        },
        {
            vraag: "Jakobus verwijt rijke landeigenaars dat zij het loon van hun maaiers achterhielden. Waarom was dat zo erg?",
            antwoorden: ["Een dagloner leefde van die dag en had niets achter de hand", "Maaiers mochten volgens de wet geen loon vragen, alleen eten", "Het loon van de oogst hoorde eerst naar de priesters te gaan", "Wie op het land werkte, kreeg altijd graan en nooit geld"],
            correct: "Een dagloner leefde van die dag en had niets achter de hand",
            bijbelplaats: "Jakobus 5:4 · Deuteronomium 24:15",
            uitleg: "De wet van Mozes schreef het voor: betaal een dagloner nog dezelfde dag, vóór zonsondergang, want hij is arm en rekent op dat geld. Jakobus beschuldigt de rijken dus niet alleen van gierigheid, maar van het overtreden van de wet."
        },
        {
            vraag: "Jakobus zegt: de boer wacht geduldig op de vroege en de late regen. Wat bedoelde hij daarmee?",
            antwoorden: ["De regen aan het begin en aan het eind van het groeiseizoen, allebei nodig voor de oogst", "De regen 's ochtends vroeg en die laat in de avond", "De regen van dit jaar en die van volgend jaar", "De eerste regen van een jonge boer en de laatste van een oude boer"],
            correct: "De regen aan het begin en aan het eind van het groeiseizoen, allebei nodig voor de oogst",
            bijbelplaats: "Jakobus 5:7",
            uitleg: "In Israël regent het niet het hele jaar door. De vroege regen valt meestal in oktober en november: na de droge zomer maakt die de grond zacht genoeg om te ploegen en te zaaien. Daarna volgt de winter, en in maart en april komt de late regen, die het graan helpt rijpen. Bleef die late regen uit, dan kon de oogst mislukken. De boer moest dus maandenlang geduld hebben."
        }
    ],
    expert: [
        {
            vraag: "Jakobus noemt een klein lichaamsdeel dat veel goeds én veel kwaads kan doen, net zoals een klein vuurtje een heel bos in brand kan zetten. Welk lichaamsdeel is dat?",
            antwoorden: ["De tong", "Het oog", "De hand", "De voet"],
            correct: "De tong",
            bijbelplaats: "Jakobus 3:5-6"
        },
        {
            vraag: "Jakobus zegt: wees niet te zeker over morgen, want je weet niet wat er gebeurt. Waarmee vergelijkt hij ons leven?",
            antwoorden: ["Met damp die even verschijnt en weer verdwijnt", "Met een sterke berg", "Met een diepe zee", "Met een ster die eeuwig aan de hemel blijft staan"],
            correct: "Met damp die even verschijnt en weer verdwijnt",
            bijbelplaats: "Jakobus 4:14"
        },
        {
            vraag: "In het boek Handelingen komt een Jakobus voor die een belangrijke leider was onder de eerste christenen. In welke stad leidde hij de gemeente?",
            antwoorden: ["Jeruzalem", "Rome", "Antiochië", "Korinte"],
            correct: "Jeruzalem",
            bijbelplaats: "Handelingen 15:13 · Galaten 1:19; 2:9",
            uitleg: "Jakobus was een belangrijke leider van de eerste christelijke gemeente in Jeruzalem. In het Nieuwe Testament wordt hij \"de broer van de Heer\" genoemd (Galaten 1:19). Later kreeg hij de bijnaam Jakobus de Rechtvaardige.\n\nIn de talen van de Bijbel kon het woord dat wij met \"broer\" vertalen ook een andere naaste verwant aanduiden. Een duidelijk voorbeeld is Abraham en Lot. Lot was de neef van Abraham, maar Abraham zegt toch tegen hem: \"wij zijn broers\" (Genesis 13:8). Sommige moderne Bijbelvertalingen vertalen dit daarom met: \"wij zijn familie\".\n\nChristenen lezen \"de broer van de Heer\" verschillend. Katholieken zien Jakobus als een naaste verwant, vaak als een neef. Zij wijzen erop dat bij het kruis een Maria staat die \"de moeder van Jakobus en Jozef\" heet (Matteüs 27:56), mogelijk dezelfde als Maria van Klopas, volgens hen een familielid van Jezus' moeder (Johannes 19:25), en dat Jezus aan het kruis Zijn moeder toevertrouwt aan de leerling van wie Hij hield (Johannes 19:26-27). In de orthodoxe kerken ziet men Jakobus meestal als een zoon van Jozef uit een eerder huwelijk. Veel protestanten zien hem als een jongere broer van Jezus, een zoon van Maria en Jozef. Zij wijzen erop dat Jezus Maria's eerstgeboren zoon heet (Lucas 2:7) en dat Matteüs de broers bij naam noemt (Matteüs 13:55).\n\nZo bestaan er verschillende visies, elk met eigen teksten waarop ze zich beroepen. De Bijbel zelf legt de familieband niet uit."
        },
        {
            vraag: "Jakobus haalt het gebod \"heb je naaste lief als jezelf\" aan en geeft die wet een bijzondere naam. Hoe noemt hij hem?",
            antwoorden: ["De koninklijke wet", "De gouden wet", "De oude wet", "De eerste wet"],
            correct: "De koninklijke wet",
            bijbelplaats: "Jakobus 2:8",
            uitleg: "Jakobus noemt \"heb je naaste lief als jezelf\" de koninklijke wet. Koninklijk laat zien hoe belangrijk deze wet is en dat ze hoort bij het leven onder Gods koningschap. De \"gouden regel\" is iets anders: behandel anderen zoals je zelf behandeld wilt worden."
        },
        {
            vraag: "Jakobus vertelt dat het drieënhalf jaar niet regende nadat Elia erom gebeden had. Toen bad Elia opnieuw. Wat gebeurde er toen?",
            antwoorden: ["De hemel gaf regen en de aarde bracht weer vruchten voort", "De droogte duurde nog drie jaar", "Er kwam een sprinkhanenplaag over het land", "De Jordaan droogde helemaal op"],
            correct: "De hemel gaf regen en de aarde bracht weer vruchten voort",
            bijbelplaats: "Jakobus 5:17-18 · 1 Koningen 18:42-45",
            uitleg: "Jakobus noemt Elia als voorbeeld: hij was een mens net als wij, en toch had zijn gebed grote kracht. Daarmee wil Jakobus de gelovigen aanmoedigen om ook zelf te bidden."
        },
        {
            vraag: "Jakobus schrijft wat de mens ontvangt die moeilijke tijden geduldig doorstaat en van God blijft houden. Wat is dat?",
            antwoorden: ["De kroon van het leven", "Roem bij alle mensen", "Een makkelijk leven", "Een lang leven op aarde"],
            correct: "De kroon van het leven",
            bijbelplaats: "Jakobus 1:12",
            uitleg: "Een kroon was in die tijd niet alleen iets voor koningen. Wie een hardloopwedstrijd won, kreeg een krans op zijn hoofd. Jakobus gebruikt dat beeld: wie volhoudt, krijgt van God niet zomaar een prijs, maar het leven zelf als erekrans."
        },
        {
            vraag: "Welke man uit het Oude Testament wordt door Jakobus \"een vriend van God\" genoemd, omdat zijn geloof bleek uit wat hij deed?",
            antwoorden: ["Abraham", "Noach", "Mozes", "Henoch"],
            correct: "Abraham",
            bijbelplaats: "Jakobus 2:23"
        },
        {
            vraag: "Jakobus zegt: wie denkt dat hij godsdienstig is, maar zijn tong niet in bedwang houdt — wat is er dan met zijn godsdienst?",
            antwoorden: ["Die is waardeloos", "Die is nog niet volmaakt", "Die telt alleen voor hemzelf", "Die moet nog groeien"],
            correct: "Die is waardeloos",
            bijbelplaats: "Jakobus 1:26"
        },
        {
            vraag: "Jakobus zegt: je gelooft dat er één God is? Goed zo! Maar wie geloven dat ook, en beven van angst?",
            antwoorden: ["De demonen", "De engelen", "De profeten", "De koningen"],
            correct: "De demonen",
            bijbelplaats: "Jakobus 2:19",
            uitleg: "Jakobus bedoelt: alleen weten dát God bestaat, is nog geen geloof. Dat weten de demonen ook. Echt geloof is vertrouwen op God, en dat zie je aan hoe je leeft."
        },
        {
            vraag: "Jakobus waarschuwt: mopper niet op elkaar. Wie staat er al voor de deur?",
            antwoorden: ["De Rechter", "De bode", "De leraar", "De belastingontvanger"],
            correct: "De Rechter",
            bijbelplaats: "Jakobus 5:9"
        },
        {
            vraag: "Jakobus schrijft aan de \"twaalf stammen in de verstrooiing\". Met welke groep worden deze woorden meestal in verband gebracht?",
            antwoorden: ["Met christenen van Joodse afkomst die verspreid in verschillende gebieden leefden", "Met Joden die nog nooit van Jezus hadden gehoord", "Met christenen die zich voor vervolging verborgen hielden", "Met de twaalf stammen die onderling ruzie hadden gekregen"],
            correct: "Met christenen van Joodse afkomst die verspreid in verschillende gebieden leefden",
            bijbelplaats: "Jakobus 1:1",
            uitleg: "\"Verstrooiing\", of diaspora, werd gebruikt voor Joden die verspreid buiten het land Israël leefden. In de tijd van Jezus woonden er al heel veel Joden buiten Israël: in Egypte, Babylonië, Klein-Azië, Griekenland en Rome. Op veel plaatsen hadden zij een eigen synagoge. Het Griekse woord diaspora betekent verstrooiing, alsof zaad is uitgestrooid over een groot veld.\n\nJakobus schrijft aan volgelingen van Jezus. Daarom worden de \"twaalf stammen in de verstrooiing\" meestal in verband gebracht met christenen met een Joodse achtergrond die verspreid in verschillende gebieden leefden. Sommige uitleggers verstaan de twaalf stammen nog ruimer als een beeld voor alle christenen."
        },
        {
            vraag: "Jakobus beschrijft wat in Gods ogen zuivere godsdienst is. Voor welke mensen moeten gelovigen bijzonder zorgen?",
            antwoorden: ["Voor wezen en weduwen die het moeilijk hebben", "Voor rijke mensen die veel aan de gemeente geven", "Voor Romeinse soldaten die na hun diensttijd naar huis terugkeerden", "Voor reizigers die naar Jeruzalem gaan"],
            correct: "Voor wezen en weduwen die het moeilijk hebben",
            bijbelplaats: "Jakobus 1:27"
        }
    ]
};

// Petrus & Judas — vragenpool (45 vragen: beginner 13, advanced 17, expert 15)
// Algemene brieven. Bundel uit 1 & 2 Petrus en Judas — gedeeld thema:
// waarschuwing tegen dwaalleraars. Formaat gelijk aan de andere boeken:
// vragenData["Petrus & Judas"] met drie niveaus (beginner/advanced/expert).
vragenData["Petrus & Judas"] = {
    beginner: [
        {
            vraag: "Petrus schrijft: geef al je zorgen aan God. Welke reden geeft hij daarvoor?",
            antwoorden: ["Omdat Hij voor jou zorgt", "Omdat Hij anders boos op je wordt", "Omdat je je zorgen beter niet aan anderen vertelt", "Omdat je zorgen dan vanzelf verdwijnen"],
            correct: "Omdat Hij voor jou zorgt",
            bijbelplaats: "1 Petrus 5:7 · Psalm 55:23",
            uitleg: "Petrus denkt hier aan een psalm: werp je zorgen op de Heer, Hij zal je staande houden. Je hoeft je zorgen dus niet in je eentje te dragen."
        },
        {
            vraag: "Judas sluit zijn brief af met een aanmoediging. Waarin moeten de gelovigen zichzelf bewaren?",
            antwoorden: ["In de liefde van God", "In de wetten van Mozes", "In hun eigen kracht", "In de tempel van God"],
            correct: "In de liefde van God",
            bijbelplaats: "Judas 1, 21",
            uitleg: "Deze Judas is niet Judas Iskariot, die Jezus verraadde. Aan het begin van zijn brief noemt hij zich \"een dienaar van Jezus Christus en een broer van Jakobus\"."
        },
        {
            vraag: "Petrus vergelijkt de gelovigen samen met een huis van God. Wie is de belangrijkste steen, de hoeksteen?",
            antwoorden: ["Jezus", "Petrus", "Mozes", "Abraham"],
            correct: "Jezus",
            bijbelplaats: "1 Petrus 2:4-6 · Matteüs 16:18",
            uitleg: "Jezus gaf Petrus de naam \"rots\". Maar in zijn brief wijst Petrus zelf naar Jezus: Hij is de hoeksteen waarop het hele huis rust."
        },
        {
            vraag: "Petrus zegt: wees gastvrij voor elkaar. Welke voorwaarde voegt hij daaraan toe?",
            antwoorden: ["Doe het zonder te mopperen", "Doe het alleen als je zelf genoeg hebt", "Doe het vooral voor wie het verdient", "Doe het zonder er te veel tijd aan te besteden"],
            correct: "Doe het zonder te mopperen",
            bijbelplaats: "1 Petrus 4:9"
        },
        {
            vraag: "Petrus schrijft dat de gelovigen zich in de omgang met elkaar met iets moeten bekleden, zoals je een kleed aantrekt. Waarmee moeten ze zich bekleden?",
            antwoorden: ["Nederigheid", "Dure kleren", "Een harnas", "Een masker"],
            correct: "Nederigheid",
            bijbelplaats: "1 Petrus 5:5"
        },
        {
            vraag: "Met welk beeld zegt Petrus hoe gelovigen met elkaar moeten omgaan?",
            antwoorden: ["Als broers en zussen", "Als goede buren", "Als bondgenoten", "Als reisgenoten"],
            correct: "Als broers en zussen",
            bijbelplaats: "1 Petrus 3:8"
        },
        {
            vraag: "Petrus schrijft over de profeten in de Bijbel: zij spraken niet zomaar hun eigen woorden. Door wie werden zij geleid?",
            antwoorden: ["Door de Heilige Geest", "Door de koning", "Door hun eigen dromen", "Door de sterren"],
            correct: "Door de Heilige Geest",
            bijbelplaats: "2 Petrus 1:21"
        },
        {
            vraag: "Judas vergelijkt dwaalleraars, die veel beloven maar niets geven, met wolken. Wat brengen die wolken niet?",
            antwoorden: ["Regen", "Wind", "Licht", "Kou"],
            correct: "Regen",
            bijbelplaats: "Judas 12"
        },
        {
            vraag: "Petrus schrijft dat Jezus onze fouten (zonden) heeft gedragen. Waar deed Hij dat?",
            antwoorden: ["Aan het kruis", "In de tempel", "Op een berg", "In de woestijn"],
            correct: "Aan het kruis",
            bijbelplaats: "1 Petrus 2:24"
        },
        {
            vraag: "In zijn tweede brief noemt Petrus een man die met zijn gezin door de ark gered werd toen de grote watervloed kwam. Over welke man gaat het?",
            antwoorden: ["Noach", "Mozes", "Abraham", "David"],
            correct: "Noach",
            bijbelplaats: "2 Petrus 2:5 · Genesis 7:13"
        },
        {
            vraag: "Petrus schrijft dat ons geloof wordt beproefd zoals iets kostbaars in het vuur wordt gezuiverd. Wat noemt hij als voorbeeld?",
            antwoorden: ["Goud", "Zilver", "IJzer", "Edelstenen"],
            correct: "Goud",
            bijbelplaats: "1 Petrus 1:7",
            uitleg: "Goud werd sterk verhit om het te zuiveren. Onzuiverheden konden daardoor worden verwijderd. Petrus gebruikt dat als beeld: moeilijke tijden kunnen laten zien hoe sterk en echt je geloof is. Petrus schrijft zelfs dat geloof kostbaarder is dan goud."
        },
        {
            vraag: "Petrus noemt de gelovigen \"vreemdelingen en bijwoners\". Wat is een bijwoner?",
            antwoorden: ["Iemand die ergens woont zonder er thuis te horen, zoals een gast in een vreemd land", "Iemand die naast de kerk woont", "Iemand die twee huizen heeft", "Iemand die de bijen van het dorp verzorgt"],
            correct: "Iemand die ergens woont zonder er thuis te horen, zoals een gast in een vreemd land",
            bijbelplaats: "1 Petrus 2:11",
            uitleg: "Een bijwoner was in de oudheid iemand die in een stad of land woonde zonder er burger te zijn. Hij woonde en werkte er, maar had niet dezelfde rechten als de burgers. Petrus gebruikt dat woord voor de gelovigen: je woont hier echt en doet volop mee, en tegelijk ligt je eigenlijke thuis bij God."
        },
        {
            vraag: "Petrus schrijft dat bij God duizend jaar is als één dag. Wat wil hij daarmee zeggen?",
            antwoorden: ["God rekent de tijd anders dan wij; wat lang duurt voor ons, is dat niet voor Hem", "God heeft duizend jaar nodig om iets te doen", "Elke dag telt bij God duizend keer mee", "De wereld bestaat precies duizend jaar"],
            correct: "God rekent de tijd anders dan wij; wat lang duurt voor ons, is dat niet voor Hem",
            bijbelplaats: "2 Petrus 3:8",
            uitleg: "Petrus schrijft dit aan mensen die ongeduldig werden: waarom duurt het zo lang voordat Jezus terugkomt? Zijn antwoord is niet dat God traag is. God is niet aan de tijd gebonden zoals wij. Wat voor ons heel lang lijkt, is voor Hem niet hetzelfde. In het vers erna legt Petrus uit waarom God nog wacht: Hij is geduldig en geeft mensen de tijd."
        }
    ],
    advanced: [
        {
            vraag: "Petrus waarschuwt de gelovigen met een krachtig beeld: de duivel gaat rond als welk dier?",
            antwoorden: ["Een brullende leeuw", "Een sluwe vos", "Een gladde slang", "Een zwarte raaf"],
            correct: "Een brullende leeuw",
            bijbelplaats: "1 Petrus 5:8, 10 · Jakobus 4:7",
            uitleg: "Een leeuw was een van de gevaarlijkste roofdieren die men in de wereld van Petrus kende. Zijn gebrul draagt onder gunstige omstandigheden zo'n acht kilometer ver: daarmee laat hij horen dat dit zijn gebied is, en wie het hoort schrikt. Petrus kiest dat dreigende beeld met opzet voor de duivel, maar hij laat het er niet bij. Blijf nuchter en waakzaam, schrijft hij, en bied weerstand: gebrul is nog geen sprong. Je hoeft het ook niet alleen te doen. Een paar zinnen verder belooft Petrus dat God zelf je sterk en standvastig zal maken. In zijn brief zegt Jakobus het nog korter: verzet je tegen de duivel, en hij vlucht van je weg."
        },
        {
            vraag: "In zijn tweede brief schrijft Petrus waar de gelovigen naar uitkijken: een plek waar alles goed en eerlijk zal zijn. Wat is dat?",
            antwoorden: ["Een nieuwe hemel en een nieuwe aarde", "Een sterke stad met hoge muren", "Een groot, vruchtbaar land", "Een rustig eiland in zee"],
            correct: "Een nieuwe hemel en een nieuwe aarde",
            bijbelplaats: "2 Petrus 3:13 · Jesaja 65:17 · Openbaring 21:1",
            uitleg: "Petrus denkt hier aan een belofte uit de profeet Jesaja. Ook het laatste boek van de Bijbel, Openbaring, eindigt met een nieuwe hemel en een nieuwe aarde."
        },
        {
            vraag: "Petrus schrijft dat God geduldig is met de mensen. Wat wil God daarmee bereiken?",
            antwoorden: ["Dat niemand verloren gaat en iedereen tot inkeer komt", "Dat de dwaalleraars zichzelf verraden", "Dat de gelovigen leren wachten", "Dat de wereld nog een tijd rustig blijft"],
            correct: "Dat niemand verloren gaat en iedereen tot inkeer komt",
            bijbelplaats: "2 Petrus 3:9"
        },
        {
            vraag: "Petrus zegt: heb elkaar vurig lief, want de liefde bedekt iets. Wat bedekt de liefde?",
            antwoorden: ["Veel zonden", "Helemaal niets", "Alleen kleine foutjes", "Alleen je eigen fouten"],
            correct: "Veel zonden",
            bijbelplaats: "1 Petrus 4:8",
            uitleg: "Petrus bedoelt niet dat je verkeerde dingen moet verbergen. Liefde helpt om elkaar te vergeven en niet ieder foutje tegen elkaar te blijven gebruiken."
        },
        {
            vraag: "Petrus zegt dat je altijd bereid moet zijn om je te verantwoorden als iemand ernaar vraagt. Waarover moet je dan kunnen vertellen?",
            antwoorden: ["Over de hoop die in je leeft", "Over de fouten die je hebt gemaakt", "Over de regels die je volgt", "Over de kerk waar je bij hoort"],
            correct: "Over de hoop die in je leeft",
            bijbelplaats: "1 Petrus 3:15",
            uitleg: "Met die hoop bedoelt Petrus het vertrouwen dat je op God hebt en de verwachting van wat Hij heeft beloofd."
        },
        {
            vraag: "Petrus herhaalt een opdracht van God uit het Oude Testament: \"Wees …, want Ik ben …\" Welk woord hoort op beide plekken?",
            antwoorden: ["heilig", "sterk", "wijs", "streng"],
            correct: "heilig",
            bijbelplaats: "1 Petrus 1:16 · Leviticus 19:2"
        },
        {
            vraag: "Petrus schrijft over de dag waarop de Heer terugkomt. Waarmee vergelijkt hij die dag?",
            antwoorden: ["Met een dief in de nacht", "Met een aangekondigde feestdag", "Met een storm die je ziet aankomen", "Met een koning met groot vertoon"],
            correct: "Met een dief in de nacht",
            bijbelplaats: "2 Petrus 3:10"
        },
        {
            vraag: "Petrus zegt dat Christus ons een voorbeeld heeft nagelaten. Met welk beeld zegt hij hoe wij Hem moeten volgen?",
            antwoorden: ["Door in Zijn voetstappen te treden", "Door Zijn mantel te dragen", "Door Zijn woorden uit je hoofd te leren", "Door Zijn sandalen aan te trekken"],
            correct: "Door in Zijn voetstappen te treden",
            bijbelplaats: "1 Petrus 2:21"
        },
        {
            vraag: "Petrus zegt: vergeld geen kwaad met kwaad, maar zegen juist. Wat belooft hij daarbij?",
            antwoorden: ["Dat je zelf zegen zult ontvangen", "Dat je vijand zal veranderen", "Dat God de ander zal straffen", "Dat je rust zult vinden"],
            correct: "Dat je zelf zegen zult ontvangen",
            bijbelplaats: "1 Petrus 3:9"
        },
        {
            vraag: "Petrus schrijft dat gelovigen niet met goud of zilver zijn vrijgekocht. Wat was veel kostbaarder?",
            antwoorden: ["Het kostbare bloed van Christus, als van een lam zonder gebrek", "De schatten van de tempel", "De wijsheid van de priesters", "De rijkdom van koningen"],
            correct: "Het kostbare bloed van Christus, als van een lam zonder gebrek",
            bijbelplaats: "1 Petrus 1:18-19 · Exodus 12:5",
            uitleg: "Vrijkopen betekende in die tijd iets heel concreets: voor een slaaf of gevangene kon een prijs betaald worden, zodat hij vrij werd. Petrus gebruikt dat beeld voor wat Jezus deed. Geen goud of zilver kon deze vrijheid kopen: Jezus gaf Zijn eigen leven. Petrus vergelijkt Hem met een lam zonder gebrek, net als het paaslam, dat ook zonder gebrek moest zijn (Exodus 12:5)."
        },
        {
            vraag: "Petrus noemt een rijtje eigenschappen die je bij je geloof moet voegen. Welke zet hij als laatste, als kroon op alles?",
            antwoorden: ["De liefde", "Veel kennis", "Grote roem", "Een lang leven"],
            correct: "De liefde",
            bijbelplaats: "2 Petrus 1:5-7"
        },
        {
            vraag: "Judas noemt een slecht voorbeeld uit het Oude Testament: een man die in woede zijn eigen broer doodde. Wie was die man?",
            antwoorden: ["Kaïn", "Esau", "Saul", "Achab"],
            correct: "Kaïn",
            bijbelplaats: "Judas 11 · Genesis 4:8"
        },
        {
            vraag: "Petrus zegt: verlang naar het zuivere woord van God, net zoals een pasgeboren baby ergens naar verlangt. Waar verlangt die baby naar?",
            antwoorden: ["Melk", "Speelgoed", "Slaap", "Muziek"],
            correct: "Melk",
            bijbelplaats: "1 Petrus 2:2 · Hebreeën 5:12-13",
            uitleg: "Een baby kan niet zonder melk, en zo kun jij niet zonder Gods woord. In Hebreeën betekent melk juist dat je nog niet verder bent. Petrus gebruikt hetzelfde beeld dus op een heel andere manier."
        },
        {
            vraag: "Judas vergelijkt mensen die mooie praatjes hebben maar niets goeds doen met bomen. Wat hebben die bomen niet?",
            antwoorden: ["Vruchten", "Bladeren", "Vogelnestjes", "Schaduw"],
            correct: "Vruchten",
            bijbelplaats: "Judas 12"
        },
        {
            vraag: "Petrus vergelijkt de gelovigen samen met een gebouw van God. Waarmee vergelijkt hij elke gelovige apart?",
            antwoorden: ["Met levende stenen", "Met sterke pilaren", "Met houten balken", "Met hoge muren"],
            correct: "Met levende stenen",
            bijbelplaats: "1 Petrus 2:5"
        },
        {
            vraag: "Petrus vergelijkt het woord van de profeten met iets dat schijnt op een donkere plaats. Aan welk voorwerp denkt hij daarbij?",
            antwoorden: ["Aan een lamp", "Aan een fakkel", "Aan een vuurtoren", "Aan een bliksemflits"],
            correct: "Aan een lamp",
            bijbelplaats: "2 Petrus 1:19"
        },
        {
            vraag: "Petrus schrijft dat je een gave van God in bruikleen hebt, zoals een goede beheerder. Wat betekent dat?",
            antwoorden: ["Je gebruikt hem om anderen te dienen", "Je mag hem houden omdat je hem verdiend hebt", "Je bewaart hem tot je volwassen bent", "Je laat ermee zien dat je beter bent dan anderen"],
            correct: "Je gebruikt hem om anderen te dienen",
            bijbelplaats: "1 Petrus 4:10",
            uitleg: "Een beheerder zorgde voor het bezit van iemand anders. Zo zijn ook je talenten niet alleen van jou: je krijgt ze van God, om er anderen mee te helpen."
        }
    ],
    expert: [
        {
            vraag: "Judas roept de gelovigen op om iets te doen voor het geloof dat eens en voorgoed aan hen is toevertrouwd. Waartoe roept hij hen op?",
            antwoorden: ["Ervoor strijden", "Het geheimhouden voor mensen buiten de gemeente", "Het aanpassen, zodat het beter bij de tijd past", "Het aan de apostelen overlaten"],
            correct: "Ervoor strijden",
            bijbelplaats: "Judas 3"
        },
        {
            vraag: "Judas eindigt zijn brief met een lofprijzing op Gods macht. Wat kan God voor de gelovigen doen?",
            antwoorden: ["Hen behoeden voor struikelen en vol vreugde bij Zich brengen", "Hen voor alle moeilijkheden op aarde sparen", "Hen meteen alle geheimen van de hemel laten begrijpen", "Hen nooit meer laten twijfelen"],
            correct: "Hen behoeden voor struikelen en vol vreugde bij Zich brengen",
            bijbelplaats: "Judas 24",
            uitleg: "Struikelen betekent hier niet dat je over een steen valt, maar dat je van God afdwaalt. Judas schrijft dat God machtig is om je daarvoor te bewaren, en dat Hij je op het eind vol vreugde bij Zich brengt."
        },
        {
            vraag: "Welke bijzondere titel geeft Petrus aan Jezus, die over alle gelovigen waakt?",
            antwoorden: ["De Opperherder, de hoogste herder van allemaal", "De herder van de apostelen", "De tempelherder", "De herder van Jeruzalem"],
            correct: "De Opperherder, de hoogste herder van allemaal",
            bijbelplaats: "1 Petrus 5:1-4 · Johannes 21:15-17",
            uitleg: "Jezus had Petrus zelf gevraagd: \"Hoed Mijn schapen.\" In zijn brief noemt Petrus zichzelf een van de oudsten, en Jezus de Opperherder. Jezus blijft de eigenlijke herder van alle gelovigen."
        },
        {
            vraag: "Hoe noemt Petrus alle gelovigen samen?",
            antwoorden: ["Een uitgekozen volk, een koninklijk priesterschap", "Een gemeenschap van leerlingen en leraren", "Een leger soldaten", "Een klas vol leerlingen"],
            correct: "Een uitgekozen volk, een koninklijk priesterschap",
            bijbelplaats: "1 Petrus 2:9 · Exodus 19:6",
            uitleg: "Petrus gebruikt hier woorden die God al bij de berg Sinaï tegen Israël sprak: jullie zullen voor Mij een koninkrijk van priesters zijn. Nu gelden ze voor alle gelovigen samen. Petrus zegt er ook bij waarvoor: om de grote daden van God bekend te maken."
        },
        {
            vraag: "Petrus schrijft dat hij met eigen ogen de glorie van Jezus zag, op een hoge berg. Wat hoorde hij daar?",
            antwoorden: ["De stem van God uit de hemel", "Een engelenkoor", "Donder en bliksem", "Het geluid van machtige bazuinen"],
            correct: "De stem van God uit de hemel",
            bijbelplaats: "2 Petrus 1:17-18 · Matteüs 17:1-5",
            uitleg: "Petrus was erbij toen Jezus op de berg van gedaante veranderde. Daar hoorde hij God zeggen: \"Dit is Mijn geliefde Zoon.\" Dat vergat hij zijn hele leven niet."
        },
        {
            vraag: "Petrus schrijft dat gelovigen opnieuw geboren zijn. Wat hebben zij daardoor gekregen?",
            antwoorden: ["Een levende hoop", "Een eigen stuk land", "Een nieuwe naam", "Een tweede verjaardag"],
            correct: "Een levende hoop",
            bijbelplaats: "1 Petrus 1:3"
        },
        {
            vraag: "In zijn tweede brief waarschuwt Petrus dat er in de laatste dagen spotters zullen komen. Wat roepen ze?",
            antwoorden: ["Waar blijft de belofte van Zijn komst? Alles blijft zoals het altijd was", "Wij hebben Hem toch nooit gezien?", "God bemoeit Zich niet met de mensen", "Al die oude verhalen over wonderen en tekenen zijn gewoon verzonnen sprookjes"],
            correct: "Waar blijft de belofte van Zijn komst? Alles blijft zoals het altijd was",
            bijbelplaats: "2 Petrus 3:3-4"
        },
        {
            vraag: "Petrus schrijft iets verrassends: er is een groep die ernaar verlangt de geheimen van Gods redding beter te begrijpen. Wie zijn dat?",
            antwoorden: ["De engelen", "De kooplieden", "De apostelen", "De Romeinse keizers"],
            correct: "De engelen",
            bijbelplaats: "1 Petrus 1:12"
        },
        {
            vraag: "Petrus verwijst naar de ark van Noach. Hoeveel mensen werden er gered?",
            antwoorden: ["Acht", "Twaalf", "Zeven", "Vier"],
            correct: "Acht",
            bijbelplaats: "1 Petrus 3:20 · Genesis 7:13",
            uitleg: "Het waren Noach en zijn vrouw, hun drie zonen Sem, Cham en Jafet, en de vrouwen van die drie zonen."
        },
        {
            vraag: "Judas haalt een profetie aan van een man uit de oertijd, de zevende vanaf Adam. Wie was die man?",
            antwoorden: ["Henoch", "Noach", "Metusalem", "Set"],
            correct: "Henoch",
            bijbelplaats: "Judas 14",
            uitleg: "Judas haalt hier een oude profetie van Henoch aan. Deze woorden zijn ook bekend uit het oude Boek Henoch, een Joods geschrift uit de eeuwen rond de tijd van Jezus. In de meeste christelijke bijbels staat dit boek niet. In Ethiopië is dat anders: de Ethiopisch-Orthodoxe Tewahedo Kerk heeft het Boek Henoch wel in haar Bijbel staan."
        },
        {
            vraag: "Petrus richt zijn eerste brief aan gelovigen die verspreid wonen. Hoe noemt hij hen?",
            antwoorden: ["Vreemdelingen in de verstrooiing", "Kinderen van de belofte", "Broeders in de Heer", "Erfgenamen van het koninkrijk"],
            correct: "Vreemdelingen in de verstrooiing",
            bijbelplaats: "1 Petrus 1:1"
        },
        {
            vraag: "Petrus verwijst naar het verhaal van Bileam, die de verkeerde weg opging. Wat deed zijn ezel om hem te waarschuwen?",
            antwoorden: ["De ezel begon te praten", "De ezel vloog weg", "De ezel werd onzichtbaar", "De ezel veranderde in goud"],
            correct: "De ezel begon te praten",
            bijbelplaats: "2 Petrus 2:15-16 · Numeri 22:28"
        },
        {
            vraag: "Judas vertelt over een aartsengel die met de duivel streed over het lichaam van Mozes. Hoe heet die aartsengel?",
            antwoorden: ["Michaël", "Gabriël", "Rafaël", "Uriël"],
            correct: "Michaël",
            bijbelplaats: "Judas 9",
            uitleg: "Dit verhaal over Michaël en het lichaam van Mozes staat niet in het Oude Testament zelf. Judas verwijst hier naar een oude Joodse overlevering. Vroege christelijke schrijvers brachten het verhaal in verband met een oud geschrift dat de Opneming van Mozes wordt genoemd. Van dat werk is tegenwoordig niet alles bewaard gebleven. Judas gebruikt het verhaal om te laten zien dat zelfs de aartsengel Michaël niet op eigen gezag de duivel veroordeelde, maar het oordeel aan God overliet."
        },
        {
            vraag: "Petrus schrijft: \"omgord de lendenen van je verstand\". Waar komt dat beeld vandaan?",
            antwoorden: ["Van het opbinden van je lange kleed met je gordel, om te werken", "Van het aantrekken van een riem waaraan het zwaard werd gehangen", "Van het vastbinden van een lastdier voordat het op weg gaat", "Van het strak spannen van een boog voor het schieten"],
            correct: "Van het opbinden van je lange kleed met je gordel, om te werken",
            bijbelplaats: "1 Petrus 1:13",
            uitleg: "Veel mensen droegen een lang kleed. Wie ging werken of op reis ging, trok het kleed omhoog en stopte het in zijn gordel, zodat hij vrij kon bewegen. Het beeld betekent dus: maak je klaar om aan de slag te gaan. Het bijzondere is dat Petrus het niet over je benen heeft maar over je denken — houd je gedachten bij elkaar in plaats van ze alle kanten op te laten waaien."
        },
        {
            vraag: "Aan het einde van zijn eerste brief stuurt Petrus groeten vanuit een plaats die hij \"Babylon\" noemt. Welke stad wordt daarmee volgens de gangbare uitleg bedoeld?",
            antwoorden: ["Rome", "Jeruzalem", "Antiochië", "Alexandrië"],
            correct: "Rome",
            bijbelplaats: "1 Petrus 5:13",
            uitleg: "Petrus schrijft letterlijk dat hij groeten stuurt vanuit \"Babylon\". Volgens de gangbare uitleg bedoelt hij daarmee Rome. Babylon was vroeger de hoofdstad van het machtige rijk dat Jeruzalem verwoestte en Gods volk in ballingschap wegvoerde. In de tijd van de eerste christenen was Rome de grote wereldmacht, en zo werd \"Babylon\" een bijnaam voor Rome. Ook Openbaring gebruikt die naam zo. De vroege christenen verbinden Petrus met Rome, waar hij volgens hun overlevering ook gestorven is. De kerkhistoricus Eusebius (rond 325) schrijft al dat Petrus met \"Babylon\" Rome bedoelde."
        }
    ]
};

// Brieven van Johannes — vragenpool (52 vragen: beginner 11, advanced 15, expert 26).
// Algemene brieven. Bundel uit 1, 2 & 3 Johannes. Bewust
// "Brieven van Johannes" (niet "Johannes"), om verwarring met het evangelie te
// voorkomen. vragenData["Brieven van Johannes"] met drie niveaus.
vragenData["Brieven van Johannes"] = {
    beginner: [
        {
            vraag: "In de eerste brief van Johannes staat een korte, beroemde zin over wie God is. Hoe luidt die zin?",
            antwoorden: ["God is liefde", "God is streng", "God is ver weg", "God is vergeetachtig"],
            correct: "God is liefde",
            bijbelplaats: "1 Johannes 4:8"
        },
        {
            vraag: "Johannes zegt: als we onze fouten (zonden) eerlijk aan God vertellen, wat doet God dan?",
            antwoorden: ["Hij vergeeft ze en maakt ons weer schoon", "Hij vergeeft ze als we het niet meer doen", "Hij vergeeft ze na verloop van tijd", "Hij vergeeft alleen onze kleine zonden"],
            correct: "Hij vergeeft ze en maakt ons weer schoon",
            bijbelplaats: "1 Johannes 1:9"
        },
        {
            vraag: "Johannes zegt: laten we niet liefhebben met alleen mooie woorden. Hoe moeten we het dan wél doen?",
            antwoorden: ["Met daden, en in waarheid", "Met dure cadeaus", "Met veel beloften", "Door er vaak met anderen over te praten"],
            correct: "Met daden, en in waarheid",
            bijbelplaats: "1 Johannes 3:18"
        },
        {
            vraag: "Johannes zegt: wie beweert dat hij van God houdt, maar zijn broeder of zuster haat — wat is zo iemand dan?",
            antwoorden: ["Een leugenaar", "Een dwaas", "Een zwakke gelovige", "Iemand die het nog moet leren"],
            correct: "Een leugenaar",
            bijbelplaats: "1 Johannes 4:20"
        },
        {
            vraag: "Johannes schrijft dat iets de angst helemaal verdrijft. Wat is dat?",
            antwoorden: ["De volmaakte liefde", "Een sterk geloof", "Veel kennis van God", "Het houden van de geboden"],
            correct: "De volmaakte liefde",
            bijbelplaats: "1 Johannes 4:17-18",
            uitleg: "Johannes zegt dat liefde en angst uiteindelijk niet bij elkaar passen. In de verzen hieromheen spreekt hij over de dag van het oordeel, en hij schrijft dat angst met straf te maken heeft. Wie leert vertrouwen op Gods liefde, hoeft daar niet bang voor te zijn. Dat betekent niet dat een gelovige nooit bang kan zijn; Johannes laat zien welke kant Gods liefde met een mens op wil."
        },
        {
            vraag: "Johannes schrijft over de Zoon, Jezus. Wat heeft iedereen die de Zoon heeft?",
            antwoorden: ["Het leven", "Een eigen huis", "Veel vrienden", "Goede cijfers op school"],
            correct: "Het leven",
            bijbelplaats: "1 Johannes 5:12"
        },
        {
            vraag: "Wat zegt Johannes dat zijn allergrootste blijdschap is?",
            antwoorden: ["Horen dat zijn \"kinderen\" in de waarheid leven", "Horen dat de gemeente groeit", "Horen dat iedereen hem bewondert", "Horen dat zijn brieven overal gelezen worden"],
            correct: "Horen dat zijn \"kinderen\" in de waarheid leven",
            bijbelplaats: "3 Johannes 4",
            uitleg: "Met zijn \"kinderen\" bedoelt Johannes niet zijn eigen kinderen, maar de gelovigen voor wie hij zorgde, zoals een vader voor zijn kinderen zorgt."
        },
        {
            vraag: "Johannes spreekt de gelovigen in zijn brief vaak aan met een liefdevol woord. Welk woord gebruikt hij?",
            antwoorden: ["Mijn kinderen", "Mijn vrienden", "Mijn dienaren", "Mijn leerlingen"],
            correct: "Mijn kinderen",
            bijbelplaats: "1 Johannes 2:1"
        },
        {
            vraag: "Johannes gebruikt het beeld van wandelen. Iemand zegt dat hij bij God hoort, maar leeft daar niet naar. Hoe wandelt zo iemand?",
            antwoorden: ["Wandelen in het donker", "Wandelen in de woestijn", "Wandelen op een doodlopende weg", "Wandelen zonder ergens aan te komen"],
            correct: "Wandelen in het donker",
            bijbelplaats: "1 Johannes 1:6-7"
        },
        {
            vraag: "Johannes schrijft hoe God Zijn grote liefde aan ons liet zien. Hoe deed Hij dat?",
            antwoorden: ["Hij stuurde Zijn enige Zoon naar de wereld", "Hij bouwde een prachtige tempel", "Hij liet een groot teken zien aan de hemel", "Hij gaf de mensen een koning"],
            correct: "Hij stuurde Zijn enige Zoon naar de wereld",
            bijbelplaats: "1 Johannes 4:9 · Johannes 3:16",
            uitleg: "Bijna dezelfde woorden staan in een van de bekendste verzen uit de Bijbel: God had de wereld zo lief, dat Hij Zijn enige Zoon gegeven heeft."
        },
        {
            vraag: "Johannes heeft nog veel te vertellen, maar hij wil het niet allemaal met pen en inkt opschrijven. Wat wil hij liever doen?",
            antwoorden: ["Zelf bij hen langskomen en het persoonlijk vertellen", "Iemand anders het laten opschrijven", "Wachten tot ze zelf naar hem toe komen", "Het geheimhouden voor de anderen"],
            correct: "Zelf bij hen langskomen en het persoonlijk vertellen",
            bijbelplaats: "2 Johannes 12 · 3 Johannes 13",
            uitleg: "Johannes noemt zijn schrijfgerei zelf: in de ene brief papier en inkt, in de andere inkt en pen. Dat papier was papyrus, gemaakt van een rietplant, en de pen was een rietstengel die schuin was afgesneden. Johannes zegt eigenlijk: ik kan nog veel meer opschrijven, maar ik kom liever zelf langs om met jullie te praten. Daardoor merk je dat deze Bijbelboeken echte brieven waren tussen mensen die elkaar kenden."
        }
    ],
    advanced: [
        {
            vraag: "Johannes legt uit waar onze liefde vandaan komt. Wat is de reden dat wij kunnen liefhebben?",
            antwoorden: ["God heeft ons het eerst liefgehad", "God draagt het ons op", "God beloont ons ervoor", "God heeft ons nu eenmaal zo gemaakt"],
            correct: "God heeft ons het eerst liefgehad",
            bijbelplaats: "1 Johannes 4:19"
        },
        {
            vraag: "Johannes schrijft dat God zo veel van ons houdt dat wij een bijzondere naam krijgen. Hoe mogen wij genoemd worden?",
            antwoorden: ["Kinderen van God", "Dienaren van de koning", "Vrienden van de wereld", "Helden van het volk"],
            correct: "Kinderen van God",
            bijbelplaats: "1 Johannes 3:1"
        },
        {
            vraag: "Johannes geeft een test waarmee je kunt nagaan of iemand de waarheid spreekt. Wat moet zo iemand erkennen over Jezus?",
            antwoorden: ["Dat Hij echt mens is geworden, van vlees en bloed", "Dat Hij uit de hemel is neergedaald", "Dat Hij de Zoon van David is", "Dat Hij de grootste profeet is"],
            correct: "Dat Hij echt mens is geworden, van vlees en bloed",
            bijbelplaats: "1 Johannes 4:2",
            uitleg: "Johannes waarschuwde voor leraren die niet wilden geloven dat Jezus echt als mens van vlees en bloed was gekomen. Daarom vindt hij dit zo belangrijk: Jezus leek niet alleen mens, Hij is werkelijk mens geworden."
        },
        {
            vraag: "Johannes zegt zelf waarom hij zijn brief geschreven heeft. Waar moesten zijn lezers zeker van worden?",
            antwoorden: ["Dat zij het eeuwige leven hebben", "Dat zij zelf nooit meer iets verkeerds zouden doen", "Dat hun gemeente de belangrijkste gemeente was", "Dat zij alle moeilijke vragen over God konden beantwoorden"],
            correct: "Dat zij het eeuwige leven hebben",
            bijbelplaats: "1 Johannes 5:13"
        },
        {
            vraag: "Johannes waarschuwt voor de antichrist, iemand die tégen Christus ingaat en de mensen wil misleiden. Hij noemt één ding waaraan je zo iemand kunt herkennen. Waaraan herken je hem?",
            antwoorden: ["Hij ontkent dat Jezus de Christus is", "Hij komt pas helemaal aan het einde van de tijd", "Hij is erg machtig en heeft een groot leger", "Hij noemt zichzelf koning over de hele wereld"],
            correct: "Hij ontkent dat Jezus de Christus is",
            bijbelplaats: "1 Johannes 2:18, 22",
            uitleg: "Johannes schrijft: jullie hebben gehoord dat de antichrist komt. En hij voegt eraan toe dat er nu al veel antichristen zijn: iedereen die ontkent dat Jezus de Christus is. Wanneer en hoe de antichrist komt, schrijft Johannes niet."
        },
        {
            vraag: "Johannes sluit zijn eerste brief af met een korte, krachtige waarschuwing. Waarvoor moeten de gelovigen oppassen?",
            antwoorden: ["Voor afgoden: nepgoden die mensen aanbidden", "Voor wilde dieren", "Voor lange reizen", "Voor de soldaten van de Romeinse keizer"],
            correct: "Voor afgoden: nepgoden die mensen aanbidden",
            bijbelplaats: "1 Johannes 5:21"
        },
        {
            vraag: "Johannes schrijft over iemand die zegt dat hij in het licht leeft, maar zijn broeder of zuster haat. Wat is er met zo iemand aan de hand?",
            antwoorden: ["Hij is nog steeds in het donker", "Hij bedriegt alleen zichzelf", "Hij moet nog groeien in het geloof", "Hij weet niet wat hij zegt"],
            correct: "Hij is nog steeds in het donker",
            bijbelplaats: "1 Johannes 2:9"
        },
        {
            vraag: "Johannes zegt: de wereld gaat voorbij, met alles wat de mensen zo graag willen. Wat bedoelt hij daarmee?",
            antwoorden: ["Dat alles wat de wereld te bieden heeft tijdelijk is", "Dat de mensen op aarde nooit echt gelukkig kunnen zijn", "Dat gelovigen niets mogen bezitten", "Dat je beter kunt verhuizen naar een ander land"],
            correct: "Dat alles wat de wereld te bieden heeft tijdelijk is",
            bijbelplaats: "1 Johannes 2:17"
        },
        {
            vraag: "Johannes schrijft waaraan wij zeker kunnen weten dat God in ons blijft en wij in Hem. Waaraan is dat?",
            antwoorden: ["Hij heeft ons Zijn Geest gegeven", "Hij heeft ons een bijzondere droom gestuurd", "Hij heeft ons een teken aan de hemel gegeven", "Hij heeft ons Zijn naam gegeven"],
            correct: "Hij heeft ons Zijn Geest gegeven",
            bijbelplaats: "1 Johannes 4:13"
        },
        {
            vraag: "Johannes noemt drie dingen die \"uit de wereld\" zijn en niet van de Vader komen. Welke drie dingen noemt hij?",
            antwoorden: ["De begeerte van de ogen, de begeerte van het lichaam en de hoogmoed", "Muziek, dans en spel", "Luiheid, jaloezie en boosheid", "Geld, geweld en leugen"],
            correct: "De begeerte van de ogen, de begeerte van het lichaam en de hoogmoed",
            bijbelplaats: "1 Johannes 2:16",
            uitleg: "Johannes waarschuwt voor verlangens die een mens kunnen gaan beheersen, en voor hoogmoed. Met hoogmoed bedoelt hij meer dan trots: je zet jezelf boven God en leeft alsof je Hem niet nodig hebt."
        },
        {
            vraag: "Johannes schrijft waaraan wij geleerd hebben wat liefde is. Waaraan is dat?",
            antwoorden: ["Doordat Jezus Zijn leven voor ons gaf", "Doordat God de wereld heeft geschapen", "Doordat God ons Zijn geboden gaf", "Doordat God ons geduldig verdraagt"],
            correct: "Doordat Jezus Zijn leven voor ons gaf",
            bijbelplaats: "1 Johannes 3:16"
        },
        {
            vraag: "Johannes schrijft dat ons eigen hart ons soms kan aanklagen, zodat we ons schuldig voelen. Wat schrijft hij tegen wie dat overkomt?",
            antwoorden: ["God is groter dan je hart en weet alles", "Dan heb je vast toch nog iets verkeerds gedaan", "Dan moet je nog een keer om vergeving vragen", "Dan luister je naar de verkeerde stem"],
            correct: "God is groter dan je hart en weet alles",
            bijbelplaats: "1 Johannes 3:20",
            uitleg: "Iedereen voelt zich weleens schuldig, soms ook als het niet nodig is. Johannes stelt gerust: God kent je beter dan je eigen hart doet. Je mag erop vertrouwen dat Hij groter is dan je schuldgevoel."
        },
        {
            vraag: "Johannes schrijft dat de gelovigen \"een zalving\" hebben gekregen. Wat gebeurde er vroeger bij een zalving?",
            antwoorden: ["Er werd olie over iemands hoofd gegoten", "Er werd water over iemands handen gegoten", "Er werd een ring aan iemands vinger geschoven", "Er werd een mantel om iemands schouders gelegd"],
            correct: "Er werd olie over iemands hoofd gegoten",
            bijbelplaats: "1 Johannes 2:20 · 1 Samuël 16:13",
            uitleg: "Koningen en priesters werden met olie gezalfd als teken dat God hen voor een taak had aangewezen. Johannes zegt iets verrassends: niet alleen leiders, maar álle gelovigen hebben die zalving gekregen. Hij gebruikt dit beeld voor iets dat de gelovigen van God hebben ontvangen en waardoor zij de waarheid kunnen herkennen en niet zomaar met misleiding hoeven mee te gaan."
        },
        {
            vraag: "Johannes komt in zijn eerste brief steeds op één opdracht terug. Hij noemt het zelfs het gebod dat zijn lezers vanaf het begin al gehoord hebben. Welke opdracht is dat?",
            antwoorden: ["Heb elkaar lief", "Blijf trouw aan de leer van de apostelen", "Wees waakzaam, want het is het laatste uur", "Leer alle psalmen uit je hoofd"],
            correct: "Heb elkaar lief",
            bijbelplaats: "1 Johannes 3:11"
        },
        {
            vraag: "Johannes geeft aan het begin van zijn brief een boodschap door die hij van Jezus zelf gehoord heeft: in God is helemaal geen duisternis. Wat is God dan wél, volgens die boodschap?",
            antwoorden: ["Licht", "Schaduw", "Nevel", "Rook"],
            correct: "Licht",
            bijbelplaats: "1 Johannes 1:5"
        }
    ],
    expert: [
        {
            vraag: "Johannes begint zijn eerste brief niet met zijn naam, maar met een verrassende bewering. Hij wil duidelijk maken dat hij zijn verhaal niet van horen zeggen heeft. Wat zegt hij over het Woord van het leven?",
            antwoorden: ["Johannes heeft Hem zelf gehoord, gezien en zelfs aangeraakt", "Johannes heeft het in een visioen van een engel te horen gekregen", "Johannes heeft het van Petrus gehoord", "Johannes heeft het bij de profeten gelezen"],
            correct: "Johannes heeft Hem zelf gehoord, gezien en zelfs aangeraakt",
            bijbelplaats: "1 Johannes 1:1"
        },
        {
            vraag: "Johannes schrijft wat ons helemaal schoon maakt van elke zonde. Wat is dat?",
            antwoorden: ["Het bloed van Jezus", "Onze eigen goede daden", "Een verre reis maken om daar je zonden achter te laten", "Het houden van de geboden"],
            correct: "Het bloed van Jezus",
            bijbelplaats: "1 Johannes 1:7",
            uitleg: "Met \"het bloed van Jezus\" bedoelt Johannes: dat Jezus Zijn leven voor ons gaf. Daardoor kan alles wat fout is, vergeven worden."
        },
        {
            vraag: "Johannes schrijft over mensen die beweren dat ze geen zonde hebben. Wat zegt hij daarover?",
            antwoorden: ["Dan bedriegen we onszelf en is de waarheid niet in ons", "Dan zijn we goed op weg", "Dan hebben we er zelf nog niet goed over nagedacht", "Dan moeten we onze broer of zus vragen om ons te vertellen wat wij allemaal verkeerd doen"],
            correct: "Dan bedriegen we onszelf en is de waarheid niet in ons",
            bijbelplaats: "1 Johannes 1:8"
        },
        {
            vraag: "Johannes schrijft dat gelovigen die tóch verkeerd doen er niet alleen voor staan: er is iemand die bij de Vader voor hen opkomt. Hoe noemt Johannes Jezus hier?",
            antwoorden: ["Onze voorspraak", "Onze rechter", "Onze leraar en gids", "Onze dienaar"],
            correct: "Onze voorspraak",
            bijbelplaats: "1 Johannes 2:1",
            uitleg: "Voorspraak is een oud woord voor iemand die het woord voor je doet. In een rechtszaak was dat degene die naast je ging staan en jouw kant van het verhaal uitlegde. De ene vertaling schrijft \"pleitbezorger\", de andere \"helper\", en in het Grieks staat er parakletos: iemand die je erbij roept om je te steunen. Johannes zegt dus: als je de fout in gaat, sta je er bij God niet alleen voor."
        },
        {
            vraag: "Johannes geeft een eenvoudige toets voor iedereen die beweert dat hij in God blijft. Wat moet zo iemand dan doen?",
            antwoorden: ["Leven zoals Jezus geleefd heeft", "Elke dag naar de tempel gaan", "De boeken van Mozes uit het hoofd leren", "Elke week een dag vasten"],
            correct: "Leven zoals Jezus geleefd heeft",
            bijbelplaats: "1 Johannes 2:6"
        },
        {
            vraag: "Johannes spreekt in één passage de gelovigen achter elkaar aan met drie verschillende namen, en hij zegt tegen elk iets anders. Welke drie namen gebruikt hij?",
            antwoorden: ["Kinderen, jongeren en vaders", "Mannen, vrouwen en kinderen", "Armen, rijken en slaven", "Joden, Grieken en Romeinen"],
            correct: "Kinderen, jongeren en vaders",
            bijbelplaats: "1 Johannes 2:12-14"
        },
        {
            vraag: "Johannes schrijft: \"Heb de wereld niet lief.\" Toch staat er ook dat God de wereld zo liefhad dat Hij Zijn Zoon gaf. Wat bedoelt Johannes hier met \"de wereld\"?",
            antwoorden: ["Alles wat mensen van God afhoudt, zoals begeerte en pronken met wat je hebt", "De aarde, met alle planten en dieren die God gemaakt heeft", "De landen buiten Israël, waar de heidenen woonden", "De grote steden, omdat je in een dorp dichter bij God bent"],
            correct: "Alles wat mensen van God afhoudt, zoals begeerte en pronken met wat je hebt",
            bijbelplaats: "1 Johannes 2:2, 15-16 · Johannes 3:16",
            uitleg: "Het Griekse woord is kosmos, \"wereld\". Johannes gebruikt het op verschillende manieren: in dezelfde brief noemt hij Jezus de verzoening voor de hele wereld (1 Johannes 2:2), en God heeft de wereld juist zo liefgehad dat Hij Zijn Zoon gaf. Maar hier bedoelt hij alles wat mensen van God afhoudt: begeerte, en pronken met wat je hebt."
        },
        {
            vraag: "Een groep mensen had de gemeente verlaten. Dat deed pijn, en Johannes trekt er een harde conclusie uit. Wat schrijft hij over hen?",
            antwoorden: ["Ze hoorden nooit echt bij ons, anders waren ze gebleven", "Ze waren gewoon boos over een ruzie en komen vast weer terug", "Ze zijn met geweld weggejaagd", "Ze zijn gewoon naar een andere stad verhuisd"],
            correct: "Ze hoorden nooit echt bij ons, anders waren ze gebleven",
            bijbelplaats: "1 Johannes 2:19"
        },
        {
            vraag: "Johannes belooft iets moois voor het moment dat Jezus verschijnt. Wat zal er dan met de gelovigen gebeuren?",
            antwoorden: ["Zij zullen aan Hem gelijk zijn", "Zij zullen Hem eindelijk begrijpen", "Zij zullen naast Hem mogen staan", "Zij zullen een nieuwe naam krijgen"],
            correct: "Zij zullen aan Hem gelijk zijn",
            bijbelplaats: "1 Johannes 3:2",
            uitleg: "Het Griekse woord dat Johannes gebruikt, homoios, betekent \"gelijk aan\" of \"lijkend op\". Dat betekent niet dat wij God worden, maar dat wij op een bijzondere manier op Christus zullen lijken. Hoe dat precies zal zijn, weten we nog niet; Johannes zegt zelf dat dat nog niet bekend is. Eén ding weet hij wel zeker: we zullen Hem zien zoals Hij werkelijk is."
        },
        {
            vraag: "In één korte zin zegt Johannes waarvoor de Zoon van God op aarde verschenen is. Wat was het doel?",
            antwoorden: ["Om de werken van de duivel te verbreken", "Om als aardse koning vanuit Jeruzalem te regeren", "Om de Romeinen uit Israël te verdrijven", "Om de wet van Mozes af te schaffen en door nieuwe regels te vervangen"],
            correct: "Om de werken van de duivel te verbreken",
            bijbelplaats: "1 Johannes 3:8",
            uitleg: "De duivel probeert kapot te maken wat God goed gemaakt heeft. Johannes zegt: daarvoor is Jezus gekomen, om dat werk te verbreken. Wie bij Jezus hoort, hoeft dus niet bang te zijn."
        },
        {
            vraag: "Johannes zegt dat je zeker kunt wéten dat je van de dood in het leven bent overgegaan. Waaraan merk je dat?",
            antwoorden: ["Dat je je broeders en zusters liefhebt", "Dat je nooit meer bang bent", "Dat je wonderen kunt doen", "Dat je alle regels van de wet uit je hoofd kent"],
            correct: "Dat je je broeders en zusters liefhebt",
            bijbelplaats: "1 Johannes 3:14"
        },
        {
            vraag: "Johannes schrijft iets schokkends over iemand die zijn broeder of zuster haat. Hij zegt niet dat zo iemand een beetje fout zit — hij zet hem meteen naast de ergste misdadiger die er bestaat. Met welke misdaad stelt Johannes haat gelijk?",
            antwoorden: ["Met moord", "Met diefstal", "Met liegen", "Met afgoderij"],
            correct: "Met moord",
            bijbelplaats: "1 Johannes 3:15 · Matteüs 5:21-22",
            uitleg: "Jezus zei in de Bergrede iets vergelijkbaars: het kwaad begint al als je een ander minacht of kleineert. Haat begint in je hart, en daar wil God het al stoppen."
        },
        {
            vraag: "Johannes schetst een situatie: iemand heeft genoeg om van te leven, ziet een broeder of zuster die echt gebrek lijdt, en sluit zijn hart voor hem. Wat concludeert Johannes daaruit?",
            antwoorden: ["Dan blijft de liefde van God niet in hem", "Dan is dat zijn eigen zaak", "Dan mag hij het later nog goedmaken", "Dan hoeft hij alleen voor hem te bidden"],
            correct: "Dan blijft de liefde van God niet in hem",
            bijbelplaats: "1 Johannes 3:17"
        },
        {
            vraag: "Johannes wil de gelovigen moed geven tegenover valse leraren. Hij wijst hen niet op hun eigen kracht of hun aantal, maar op iets anders. Wat schrijft hij?",
            antwoorden: ["Hij die in jullie is, is groter dan hij die in de wereld is", "Jullie zijn met meer mensen dan zij", "Jullie kennen de heilige boeken veel beter dan zij dat doen", "Jullie hebben betere argumenten dan zij"],
            correct: "Hij die in jullie is, is groter dan hij die in de wereld is",
            bijbelplaats: "1 Johannes 4:4",
            uitleg: "Met \"Hij die in jullie is\" bedoelt Johannes God, die door Zijn Geest in de gelovigen woont. \"Hij die in de wereld is\" is de tegenstander van God. Johannes zegt: God is altijd sterker."
        },
        {
            vraag: "Johannes schrijft nuchter dat niemand God ooit heeft gezien. Wat gebeurt er als wij elkaar liefhebben?",
            antwoorden: ["Dan blijft God in ons, en Zijn liefde wordt in ons volmaakt", "Dan wordt ons leven vanzelf makkelijker", "Dan hoeven we de geboden niet meer te houden", "Dan worden we nooit meer ziek"],
            correct: "Dan blijft God in ons, en Zijn liefde wordt in ons volmaakt",
            bijbelplaats: "1 Johannes 4:12"
        },
        {
            vraag: "Johannes schrijft dat Gods geboden niet zwaar zijn. Wat zegt hij direct daarna over iemand die uit God geboren is?",
            antwoorden: ["Die overwint de wereld", "Die hoeft geen geboden meer te houden", "Die doet nooit meer iets verkeerd", "Die begrijpt vanzelf alles wat God wil"],
            correct: "Die overwint de wereld",
            bijbelplaats: "1 Johannes 5:3-4"
        },
        {
            vraag: "Johannes moedigt de gelovigen aan om vrijmoedig tot God te bidden: je mag alles vragen. Maar hij noemt er één voorwaarde bij. Welke voorwaarde is dat?",
            antwoorden: ["Dat we vragen wat overeenkomt met Zijn wil", "Dat we hard genoeg spreken, zodat God het kan horen", "Dat we het precies drie keer achter elkaar vragen", "Dat we het 's ochtends vroeg vragen, als God nog tijd heeft"],
            correct: "Dat we vragen wat overeenkomt met Zijn wil",
            bijbelplaats: "1 Johannes 5:14"
        },
        {
            vraag: "De schrijver van de tweede en derde brief van Johannes noemt zichzelf niet bij naam, maar met een titel. Welke titel gebruikt hij?",
            antwoorden: ["De oudste", "De koning", "De profeet", "De herder"],
            correct: "De oudste",
            bijbelplaats: "2 Johannes 1 · 3 Johannes 1",
            uitleg: "In het Grieks staat er presbyteros: de oudere, de oudste. Uit dat woord zijn later twee woorden ontstaan die we nu nog kennen: priester, en presbyter, een ander woord voor ouderling."
        },
        {
            vraag: "In zijn tweede brief waarschuwt Johannes voor misleiders die de wereld zijn ingegaan. Wat beweren zij?",
            antwoorden: ["Dat Jezus niet echt als mens gekomen is", "Dat Jezus nooit heeft bestaan", "Dat Jezus alleen een profeet was", "Dat Jezus niet is opgestaan"],
            correct: "Dat Jezus niet echt als mens gekomen is",
            bijbelplaats: "2 Johannes 7"
        },
        {
            vraag: "Johannes geeft in zijn tweede brief een strenge raad over dwaalleraars die langskomen en niet bij de leer van Christus blijven. Wat moeten de gelovigen met zulke mensen doen?",
            antwoorden: ["Hen niet in huis nemen en niet begroeten", "Hen een aanbevelingsbrief meegeven voor de volgende gemeente", "Hen doorsturen naar de oudsten", "Hen uitnodigen om in de gemeente te spreken"],
            correct: "Hen niet in huis nemen en niet begroeten",
            bijbelplaats: "2 Johannes 10",
            uitleg: "In de tijd van Johannes reisden leraren van plaats naar plaats en sliepen zij vaak bij mensen thuis. Wie zo'n leraar onderdak gaf, hielp hem daarmee ook om zijn boodschap verder te verspreiden. Johannes zegt dus niet dat je onvriendelijk moet zijn tegen iedereen die anders denkt. Hij waarschuwt de gemeente dat ze dwaalleraars geen plek en steun moeten geven om hun leer te verspreiden."
        },
        {
            vraag: "Johannes prijst Gajus, omdat die rondreizende gelovigen gastvrij ontving, ook al kende hij hen niet. Waarom is dat zo belangrijk?",
            antwoorden: ["Zo word je zelf medewerker van de waarheid", "Zo leer je mensen uit andere landen kennen", "Zo krijg je aanzien in de gemeente", "Zo hoef je zelf niet ver weg te gaan om deze mensen te bezoeken"],
            correct: "Zo word je zelf medewerker van de waarheid",
            bijbelplaats: "3 Johannes 8"
        },
        {
            vraag: "In zijn derde brief schrijft Johannes over Diotrefes, een man die in de gemeente graag de eerste wilde zijn — hij speelde er de baas. Wat deed hij met rondreizende gelovigen die langskwamen?",
            antwoorden: ["Hij liet hen er niet in, en wie dat wél deed zette hij de gemeente uit", "Hij liet hen eerst een examen over de Schriften afleggen", "Hij stuurde hen door naar Johannes", "Hij nam hen op, maar liet hen niet spreken"],
            correct: "Hij liet hen er niet in, en wie dat wél deed zette hij de gemeente uit",
            bijbelplaats: "3 Johannes 9-10"
        },
        {
            vraag: "Tegen het einde van zijn derde brief geeft Johannes een vuistregel van maar een paar woorden. Wat schrijft hij?",
            antwoorden: ["Volg niet het kwade na, maar het goede", "Volg je eigen hart", "Volg de meerderheid, dan zit je altijd goed", "Volg de oudste van de gemeente"],
            correct: "Volg niet het kwade na, maar het goede",
            bijbelplaats: "3 Johannes 11"
        },
        {
            vraag: "In de derde brief van Johannes staat het woord \"gemeente\"; veel vertalingen schrijven daar \"kerk\". Van welk Grieks woord stamt ons Nederlandse woord kerk af?",
            antwoorden: ["Van kyriakon, \"wat van de Heer is\"", "Van ekklesia, \"de bijeengeroepen groep\"", "Van synagoge, \"de samenkomst\"", "Van basiliek, \"het koningshuis\""],
            correct: "Van kyriakon, \"wat van de Heer is\"",
            bijbelplaats: "3 Johannes 6",
            uitleg: "Kerk komt van kyriakon, \"wat van de Heer is\". Via het Germaans werd dat kerk in het Nederlands, Kirche in het Duits, church in het Engels en kirke in het Deens. Het Griekse ekklesia ging een andere weg: in het Latijn werd het ecclesia, en daaruit ontstonden het Franse église, het Spaanse iglesia en het Italiaanse chiesa. Twee woorden voor dezelfde zaak — het ene noemt het huis van de Heer, het andere de mensen die bij elkaar geroepen zijn."
        },
        {
            vraag: "Johannes noemt Jezus de \"verzoening\" voor onze zonden. Het Nederlandse woord verzoening hangt samen met het woord zoen. Hoe zit dat?",
            antwoorden: ["Zoen betekende eerst verzoening of vrede, en pas later een kus", "Zoen is een verkorting van verzoening en kwam later", "Zoen komt van een oud woord dat zoet betekende", "Beide woorden zijn uit het Latijn vertaald"],
            correct: "Zoen betekende eerst verzoening of vrede, en pas later een kus",
            bijbelplaats: "1 Johannes 2:2",
            uitleg: "In het Middelnederlands was een \"soene\" een vrede of een goedmaking. Een zoenoffer was een offer om vrede te sluiten en zoengeld was geld waarmee je een ruzie afkocht. Pas veel later ging het woord de kus betekenen die bij zo'n verzoening hoorde. Als Johannes Jezus de verzoening noemt, bedoelt hij: door Hem is de breuk tussen God en mensen goedgemaakt."
        },
        {
            vraag: "Johannes schrijft dat gelovigen bij elkaar én bij God horen en samen in het geloof delen. Het Griekse woord daarvoor is koinonia. Dat woord werd ook gebruikt bij handel en samenwerking. Wat kon het daar betekenen?",
            antwoorden: ["Samen eigenaar zijn van één zaak", "Geld lenen aan iemand die je goed vertrouwt", "Een afspraak door een schrijver laten vastleggen", "Voor iemand werken tegen een vast loon per dag"],
            correct: "Samen eigenaar zijn van één zaak",
            bijbelplaats: "1 Johannes 1:3",
            uitleg: "Koinonia betekent gemeenschap: samen delen, samen ergens deel van zijn. In de handel gebruikte men het ook voor mensen die samen eigenaar waren van iets, zoals een bedrijf. Een verwant woord is koinonos, partner: Lucas noemt Jakobus en Johannes de partners van Simon in het vissersbedrijf (Lucas 5:10). Johannes gebruikt het voor de band van de gelovigen met elkaar en met God. Het gaat dus om veel meer dan gezellig samen zijn."
        }
    ]
};

// Openbaring — vragenpool (49 vragen: beginner 14, advanced 18, expert 17)
// Laatste boek van het NT, enkel-boek-tegel zoals Handelingen. Bewust gestuurd
// op de hoopvolle, wonderlijke kant; neutraal t.a.v. eindtijd-uitleg.
vragenData["Openbaring"] = {
    beginner: [
        {
            vraag: "Aan het einde van Openbaring ziet Johannes iets wat er nog nooit geweest is: de oude wereld verdwijnt, en er komt iets compleet nieuws voor in de plaats. Wat ziet Johannes dan?",
            antwoorden: ["Een nieuwe hemel en een nieuwe aarde", "Een nieuwe zon en een nieuwe maan", "Een stad diep onder de zee", "Een groot schip op een wilde zee"],
            correct: "Een nieuwe hemel en een nieuwe aarde",
            bijbelplaats: "Openbaring 21:1"
        },
        {
            vraag: "In de nieuwe wereld troost God Zijn mensen zoals een vader zijn kind troost. Johannes schrijft dat God iets van hun gezicht wegveegt, en dat het daarna nooit meer terugkomt. Wat veegt God weg?",
            antwoorden: ["De tranen", "Het stof", "Het zweet", "De modder"],
            correct: "De tranen",
            bijbelplaats: "Openbaring 21:4 · Jesaja 25:8",
            uitleg: "Johannes schrijft erbij: er zal geen dood meer zijn, geen verdriet en geen pijn. Dat had de profeet Jesaja al eeuwen eerder beloofd."
        },
        {
            vraag: "In Zijn brief aan de gemeente in Laodicea zegt Jezus: \"Ik sta voor de deur en Ik klop.\" Wat gebeurt er als iemand die deur voor Hem opendoet?",
            antwoorden: ["Jezus komt binnen en brengt tijd met hem door aan tafel", "Jezus groet even snel en is daarna weer weg", "Jezus blijft buiten staan", "Jezus stuurt een engel in Zijn plaats naar binnen"],
            correct: "Jezus komt binnen en brengt tijd met hem door aan tafel",
            bijbelplaats: "Openbaring 3:20",
            uitleg: "Jezus dringt niet naar binnen. Hij klopt, en wacht tot iemand opendoet. Samen eten was in die tijd een teken van vriendschap."
        },
        {
            vraag: "Steeds opnieuw ziet Johannes bij de troon een dier dat geslacht is en tóch leeft. Met dat dier wordt Jezus bedoeld, die Zichzelf opofferde. Welk dier is het?",
            antwoorden: ["Een lam", "Een duif", "Een adelaar", "Een vis"],
            correct: "Een lam",
            bijbelplaats: "Openbaring 5:6"
        },
        {
            vraag: "God spreekt vanaf Zijn troon, en het is een van de kortste en mooiste zinnen van het hele boek: \"Zie, Ik maak alles …\" Hoe gaat die zin verder?",
            antwoorden: ["nieuw", "goed", "af", "groot"],
            correct: "nieuw",
            bijbelplaats: "Openbaring 21:5"
        },
        {
            vraag: "Openbaring is een bijzonder boek vol visioenen over God, Jezus en wat er uiteindelijk met de wereld zal gebeuren. Welke plaats heeft het in de Bijbel?",
            antwoorden: ["Het is het allerlaatste boek van de hele Bijbel", "Het is het eerste boek van het Nieuwe Testament", "Het staat precies in het midden van de Bijbel", "Het staat vlak na de vier evangeliën"],
            correct: "Het is het allerlaatste boek van de hele Bijbel",
            bijbelplaats: "algemeen"
        },
        {
            vraag: "Johannes ziet een menigte die zo groot is dat niemand hen tellen kan. Ze staan voor de troon met palmtakken in hun handen. Waar komen al die mensen vandaan?",
            antwoorden: ["Uit alle volken, talen en landen", "Ze komen allemaal uit dezelfde stad", "Het zijn alleen mensen uit Israël", "Dat zijn de inwoners van Rome"],
            correct: "Uit alle volken, talen en landen",
            bijbelplaats: "Openbaring 7:9"
        },
        {
            vraag: "Bij de troon van God staan vier bijzondere wezens die dag en nacht dezelfde woorden blijven roepen. Welke woorden zijn dat?",
            antwoorden: ["Heilig, heilig, heilig", "Sterk, sterk, sterk", "Hoog, hoog, hoog", "Ver, ver, ver"],
            correct: "Heilig, heilig, heilig",
            bijbelplaats: "Openbaring 4:8 · Jesaja 6:3",
            uitleg: "Dezelfde woorden hoorde de profeet Jesaja al in zijn visioen van God. In veel kerken worden ze tot op vandaag gezongen."
        },
        {
            vraag: "In Openbaring dragen de mensen voor Gods troon allemaal kleren van dezelfde kleur. Welke kleur is dat?",
            antwoorden: ["Wit", "Rood", "Blauw", "Goud"],
            correct: "Wit",
            bijbelplaats: "Openbaring 7:9"
        },
        {
            vraag: "Openbaring eindigt met een belofte van Jezus zelf, vlak voor het laatste gebed van het boek. Wat zegt Hij over Zijn terugkomst?",
            antwoorden: ["Ik kom spoedig", "Ik kom nog lang niet", "Wacht maar duizend jaar", "Ik kom pas als iedereen gelooft"],
            correct: "Ik kom spoedig",
            bijbelplaats: "Openbaring 22:20",
            uitleg: "Johannes antwoordt meteen met een kort gebed: \"Amen, kom, Heer Jezus!\" De eerste christenen baden dat vaak, in het Aramees: marana tha."
        },
        {
            vraag: "Johannes hoort een luide stem bij de troon die vertelt wat het allermooiste is van de nieuwe wereld — mooier nog dan de gouden straten: \"Gods woning is bij de mensen: Hij zal bij hen …\" Hoe gaat het verder?",
            antwoorden: ["wonen", "langskomen", "wegblijven", "af en toe komen logeren"],
            correct: "wonen",
            bijbelplaats: "Openbaring 21:3"
        },
        {
            vraag: "Jezus belooft: wie trouw blijft tot de dood, krijgt de kroon van het leven. Wat voor kroon bedoelt Hij?",
            antwoorden: ["De krans die de winnaar van een wedstrijd op zijn hoofd kreeg", "De gouden kroon van een koning", "De doornenkroon die Jezus zelf droeg", "Een kroon van zilver, zoals de priesters droegen"],
            correct: "De krans die de winnaar van een wedstrijd op zijn hoofd kreeg",
            bijbelplaats: "Openbaring 2:10",
            uitleg: "Het Griekse woord dat hier voor kroon staat, stephanos, is de krans die een winnaar bij een wedstrijd kreeg, en niet de kroon van een koning. Het beeld betekent dus: wie trouw blijft, ontvangt van God de echte overwinning."
        },
        {
            vraag: "Johannes ziet een boekrol die met zeven zegels is dichtgemaakt. Waarvoor gebruikte men een zegel?",
            antwoorden: ["Om iets dicht te houden, zodat je kon zien of iemand het geopend had", "Om te tonen hoe duur een boekrol was", "Om de bladzijden bij elkaar te houden", "Om het papier tegen vocht te beschermen"],
            correct: "Om iets dicht te houden, zodat je kon zien of iemand het geopend had",
            bijbelplaats: "Openbaring 5:1",
            uitleg: "Een zegel was een klodder was of klei met daarin de afdruk van een stempel of ring. Wie de rol wilde lezen, moest het zegel breken. Zo kon iedereen zien of de rol al geopend was."
        },
        {
            vraag: "Helemaal aan het begin van Openbaring stelt God Zichzelf voor met twee Griekse letters: de alfa en de omega — de eerste en de laatste letter van het alfabet. Wat wil God daarmee zeggen?",
            antwoorden: ["Ik ben het begin en het einde", "Ik ben de koning van het alfabet", "Ik ben de leraar van alle talen", "Ik ken alle letters uit Mijn hoofd"],
            correct: "Ik ben het begin en het einde",
            bijbelplaats: "Openbaring 1:8"
        }
    ],
    advanced: [
        {
            vraag: "Jezus draagt Johannes op alles op te schrijven wat hij ziet, en het te sturen naar zeven plaatsen in Klein-Azië: Efeze, Smyrna, Pergamum en vier andere. Naar wie gaan die zeven brieven?",
            antwoorden: ["Naar zeven gemeenten", "Naar zeven koningen", "Naar zeven landen", "Naar zeven tempels"],
            correct: "Naar zeven gemeenten",
            bijbelplaats: "Openbaring 1:11"
        },
        {
            vraag: "Johannes ziet een boekrol die met zeven zegels is dichtgemaakt. Niemand in de hemel of op de aarde kan hem openen; mensen zijn er zelfs verdrietig over. Wie blijkt het uiteindelijk wél te mogen doen?",
            antwoorden: ["Het Lam: Jezus", "De sterkste engel, aartsengel Michaël", "De oudste in de hemel", "Johannes zelf"],
            correct: "Het Lam: Jezus",
            bijbelplaats: "Openbaring 5:1-7"
        },
        {
            vraag: "In zijn eerste visioen ziet Johannes Jezus staan tussen zeven gouden kandelaars. Jezus legt zelf uit wat die kandelaars betekenen. Waar staan de zeven kandelaars voor?",
            antwoorden: ["De zeven gemeenten die de brieven krijgen", "De zeven dagen van de schepping", "De zeven aartsengelen", "De zeven heuvels van Rome"],
            correct: "De zeven gemeenten die de brieven krijgen",
            bijbelplaats: "Openbaring 1:20",
            uitleg: "Jezus legt in het visioen zelf uit wat de kandelaars betekenen: de zeven gemeenten. Het beeld laat zien dat Hij midden tussen Zijn gemeenten staat, niet ver weg erboven."
        },
        {
            vraag: "In het nieuwe Jeruzalem hoeft niemand ooit nog een lamp aan te doen, en de poorten gaan nooit meer dicht. Wat bestaat daar niet meer?",
            antwoorden: ["De nacht", "De regen", "De kou", "De wind"],
            correct: "De nacht",
            bijbelplaats: "Openbaring 21:25"
        },
        {
            vraag: "In de hemel klinkt luid gejuich: het grote feest kan beginnen, want het Lam en alle gelovigen samen horen nu voorgoed bij elkaar. Met welk feest wordt die ontmoeting vergeleken?",
            antwoorden: ["Een bruiloftsfeest", "Een verjaardagsfeest", "Een oogstfeest", "Een afscheidsfeest"],
            correct: "Een bruiloftsfeest",
            bijbelplaats: "Openbaring 19:7-9"
        },
        {
            vraag: "Johannes is zo onder de indruk van de engel die hem alles laat zien, dat hij voor hem op de knieën valt om hem te aanbidden. Wat zegt de engel dan?",
            antwoorden: ["Doe dat niet! Aanbid alleen God", "Goed zo, ga door", "Buig nog dieper", "Sta op en volg mij naar de hoge hemel"],
            correct: "Doe dat niet! Aanbid alleen God",
            bijbelplaats: "Openbaring 22:8-9"
        },
        {
            vraag: "Johannes ziet de heilige stad uit de hemel neerdalen, prachtig versierd, alsof ze op weg is naar haar grote dag. Waarmee wordt het nieuwe Jeruzalem vergeleken?",
            antwoorden: ["Met een bruid", "Met een koningin", "Met een tuin", "Met een ster"],
            correct: "Met een bruid",
            bijbelplaats: "Openbaring 21:2"
        },
        {
            vraag: "Door het hemelse Jeruzalem stroomt een bijzondere rivier, helder als kristal, die ontspringt bij de troon van God. Wat doet dat water?",
            antwoorden: ["Het geeft leven", "Het geeft wijsheid", "Het maakt oude mensen weer jong", "Het laat wie erin kijkt de toekomst zien"],
            correct: "Het geeft leven",
            bijbelplaats: "Openbaring 22:1"
        },
        {
            vraag: "In Openbaring, in de brief aan de gemeente in Pergamum, belooft Jezus dat wie overwint een witte steen krijgt, met daarop iets geschreven dat niemand anders kent. Wat staat er op die steen?",
            antwoorden: ["Een nieuwe naam", "Een geheime code", "De naam van de steen", "Het wifiwachtwoord voor de hemel"],
            correct: "Een nieuwe naam",
            bijbelplaats: "Openbaring 2:17"
        },
        {
            vraag: "Rondom Gods troon zitten vierentwintig oudsten op hun eigen tronen. Als zij God aanbidden, vallen ze voor Hem neer en leggen ze iets voor de troon. Wat leggen zij daar neer?",
            antwoorden: ["Hun kronen", "Hun pen", "Hun portemonnee", "Hun sleutels"],
            correct: "Hun kronen",
            bijbelplaats: "Openbaring 4:10",
            uitleg: "Met dat gebaar laten ze zien: alle eer hoort bij God. Wat ze zelf gekregen hebben, geven ze aan Hem terug."
        },
        {
            vraag: "Aan weerskanten van de rivier staat een bijzondere boom, die twaalf keer per jaar vrucht draagt. Ook de bladeren hebben een doel. Waar zijn de bladeren voor?",
            antwoorden: ["Om de volken te genezen", "Om erop te schrijven", "Om er thee van te zetten", "Om de stad mee te versieren"],
            correct: "Om de volken te genezen",
            bijbelplaats: "Openbaring 22:2 · Ezechiël 47:12",
            uitleg: "De profeet Ezechiël zag eeuwen eerder bijna hetzelfde: een rivier vanuit Gods huis, met aan de oevers bomen waarvan de bladeren genezen."
        },
        {
            vraag: "Het laatste boek van de Bijbel heet \"Openbaring\". Wat betekent dat woord?",
            antwoorden: ["Een onthulling: iets wordt zichtbaar wat eerst verborgen was", "Een boodschap die alleen door priesters gelezen mocht worden", "Het einde van alles wat er ooit op de aarde geweest is", "Een lied dat bij het slot van een boek hoort"],
            correct: "Een onthulling: iets wordt zichtbaar wat eerst verborgen was",
            bijbelplaats: "Openbaring 1:1",
            uitleg: "Het Griekse woord is apokalypsis (<span class='grieks'>ἀποκάλυψις</span>) en betekent \"onthulling\" of \"openbaring\": iets wat verborgen was, wordt zichtbaar gemaakt. Je kunt het vergelijken met een doek dat wordt weggetrokken, zoals bij de onthulling van een standbeeld. Van datzelfde woord komt ons woord \"apocalyps\". Openbaring laat zien wie werkelijk koning is, en vertelt over Gods beloften voor de toekomst. Daarom staat het vol beelden: die laten zien wat je met het blote oog niet ziet."
        },
        {
            vraag: "Zeven engelen blazen in Openbaring op een bazuin. Waarvoor gebruikte men zo'n luid blaasinstrument vooral?",
            antwoorden: ["Om een duidelijk signaal te geven, bijvoorbeeld bij gevaar, een bijeenkomst of een belangrijke gebeurtenis", "Om rustige achtergrondmuziek te spelen tijdens een maaltijd", "Om zangers precies de melodie voor te spelen", "Om kinderen te leren hoe muzieknoten klonken"],
            correct: "Om een duidelijk signaal te geven, bijvoorbeeld bij gevaar, een bijeenkomst of een belangrijke gebeurtenis",
            bijbelplaats: "Openbaring 8:6",
            uitleg: "Een bazuin of trompet kon gebruikt worden om een krachtig signaal te geven: bijvoorbeeld om mensen bijeen te roepen, voor gevaar te waarschuwen of een belangrijke gebeurtenis aan te kondigen. In Openbaring kondigt het blazen van de bazuinen telkens aan dat er iets belangrijks gaat gebeuren."
        },
        {
            vraag: "In de hemel klinkt \"Halleluja\". Wat betekent dat woord?",
            antwoorden: ["Prijs de HEER, in het Hebreeuws", "Zo is het, dat staat vast en het is waar", "De Heer komt — kom toch, Heer Jezus", "Red ons toch, kom ons te hulp"],
            correct: "Prijs de HEER, in het Hebreeuws",
            bijbelplaats: "Openbaring 19:1",
            uitleg: "Halleluja is geen Grieks maar Hebreeuws: <span class='hebreeuws'>הַלְלוּ יָהּ</span>. Hallelu betekent \"prijst\", en Jah is de verkorte vorm van Gods naam. Net als amen hebben veel talen het woord vrijwel onvertaald overgenomen. In heel Openbaring staat het alleen in hoofdstuk 19, maar daar klinkt het wel vier keer in één groot hemels loflied."
        },
        {
            vraag: "Wie overwint, krijgt \"verborgen manna\". Wat was manna oorspronkelijk?",
            antwoorden: ["Het brood dat God Zijn volk in de woestijn elke ochtend gaf", "Het meel waarvan de priesters de toonbroden bakten", "De honing die men vond in de rotsen bij Sinaï", "Het graan dat men bewaarde voor jaren van hongersnood"],
            correct: "Het brood dat God Zijn volk in de woestijn elke ochtend gaf",
            bijbelplaats: "Openbaring 2:17 · Exodus 16:15, 21",
            uitleg: "Toen de Israëlieten het voor het eerst zagen, vroegen ze elkaar: \"Wat is dit?\" In het Hebreeuws klinkt dat als \"man hoe\", en zo kreeg het manna zijn naam."
        },
        {
            vraag: "Aan het begin van Openbaring noemt God Zich \"de Alfa en de Omega\". Aan het eind van het boek zegt nog iemand dat over Zichzelf. Wie is dat?",
            antwoorden: ["Jezus", "De engel die Johannes alles liet zien", "Johannes zelf", "De oudste van de vierentwintig oudsten"],
            correct: "Jezus",
            bijbelplaats: "Openbaring 1:8; 22:13, 16",
            uitleg: "Aan het begin zegt God het, en aan het eind zegt Jezus het. Wat Openbaring over God zegt, zegt het dus ook over Jezus."
        },
        {
            vraag: "Johannes schrijft dat hij op het eiland Patmos was vanwege \"het woord van God en het getuigenis van Jezus\". Waarom verbleef hij daar volgens oude christelijke overlevering?",
            antwoorden: ["Hij was erheen verbannen vanwege zijn geloof en verkondiging", "Hij was er op vakantie om uit te rusten", "Hij was er geboren en was teruggekeerd naar zijn streek", "Hij was erheen gevlucht voor een storm op zee"],
            correct: "Hij was erheen verbannen vanwege zijn geloof en verkondiging",
            bijbelplaats: "Openbaring 1:9",
            uitleg: "Johannes schrijft zelf dat hij op Patmos was \"vanwege het woord van God en het getuigenis van Jezus\". Oude christelijke overlevering vertelt dat hij naar het eiland was verbannen; Eusebius plaatst dat in de tijd van keizer Domitianus, aan het einde van de eerste eeuw. De Romeinen gebruikten zulke eilanden als ballingsoord: wie verbannen was, mocht niet zomaar terugkeren. Patmos is een klein, rotsachtig Grieks eiland, vlak voor de kust van Turkije. Vanaf daar schrijft Johannes aan de zeven gemeenten in Klein-Azië."
        },
        {
            vraag: "Een engel met een gouden meetlat meet de stad op. De lengte, de breedte en de hoogte blijken precies gelijk te zijn. Welke vorm had de stad dus?",
            antwoorden: ["Een kubus: een blok dat even lang, breed als hoog is", "Een hoge, spitse punt zoals een toren", "Een ring, zoals een donut", "Een lange rechthoek, zoals een voetbalveld"],
            correct: "Een kubus: een blok dat even lang, breed als hoog is",
            bijbelplaats: "Openbaring 21:16 · 1 Koningen 6:20",
            uitleg: "Ook het allerheiligste in de tempel van Salomo was een kubus, even lang, breed als hoog. De hele nieuwe stad is dus als één groot allerheiligste: overal is God dichtbij."
        }
    ],
    expert: [
        {
            vraag: "In de nieuwe stad stroomt een heldere rivier, en daarlangs groeit een bijzondere boom. Welke boom is dat?",
            antwoorden: ["De boom van het leven", "De olijfboom", "De wijnstok", "De vijgenboom"],
            correct: "De boom van het leven",
            bijbelplaats: "Openbaring 22:1-2 · Genesis 2:9; 3:22-24",
            uitleg: "Deze boom stond al in de tuin van Eden, helemaal aan het begin van de Bijbel. Na de zondeval konden de mensen er niet meer bij. Aan het eind van de Bijbel staat hij er weer: het verhaal is rond."
        },
        {
            vraag: "Op de twaalf poorten van het nieuwe Jeruzalem staan twaalf namen geschreven. Van wie zijn die namen?",
            antwoorden: ["Van de twaalf stammen van Israël", "Van de twaalf apostelen", "Van twaalf engelen", "Van twaalf koningen van Israël"],
            correct: "Van de twaalf stammen van Israël",
            bijbelplaats: "Openbaring 21:12"
        },
        {
            vraag: "Wat Johannes rondom de troon ziet, doet denken aan het teken dat God ooit aan Noach gaf. Wat zag hij?",
            antwoorden: ["Een regenboog", "Een muur van vuur", "Een dikke mist", "Een rij sterren"],
            correct: "Een regenboog",
            bijbelplaats: "Openbaring 4:3 · Genesis 9:13"
        },
        {
            vraag: "Helemaal aan het einde van Openbaring stelt Jezus Zichzelf voor met een naam waar een ster in zit. Welke naam gebruikt Hij voor Zichzelf?",
            antwoorden: ["De stralende morgenster", "De vallende ster", "De avondster", "De noorderster"],
            correct: "De stralende morgenster",
            bijbelplaats: "Openbaring 22:16",
            uitleg: "De morgenster die je vlak voor zonsopgang helder aan de oostelijke hemel kunt zien, is meestal de planeet Venus. Haar verschijning kondigt als het ware aan dat de nacht bijna voorbij is en de nieuwe dag eraan komt. Johannes schrijft aan mensen die het zwaar hadden. Dat Jezus Zichzelf de stralende morgenster noemt, geeft daarom een beeld van hoop: het donker duurt niet eeuwig."
        },
        {
            vraag: "De stadsmuur van het nieuwe Jeruzalem heeft twaalf poorten, en elke poort is uit één stuk gemaakt van hetzelfde bijzondere materiaal. Welk materiaal is dat?",
            antwoorden: ["Parels", "Goud", "Zilver", "Diamant"],
            correct: "Parels",
            bijbelplaats: "Openbaring 21:21",
            uitleg: "Elke poort was één enkele, reusachtige parel. Daar komt ons woord \"parelpoort\" vandaan."
        },
        {
            vraag: "Johannes beschrijft het nieuwe Jeruzalem heel uitgebreid. Toch ziet hij één gebouw er niet, omdat God en het Lam zelf die plaats innemen. Wat ontbreekt er in het nieuwe Jeruzalem?",
            antwoorden: ["De tempel", "De stadsmuur", "De poorten", "De rivier"],
            correct: "De tempel",
            bijbelplaats: "Openbaring 21:22",
            uitleg: "Een tempel was de plek waar God tussen Zijn volk woonde. In de nieuwe stad is God zelf overal aanwezig. Daarom is er geen tempel meer nodig."
        },
        {
            vraag: "De nieuwe stad heeft geen zon en geen maan nodig, en toch is het er nooit donker. Hoe komt dat?",
            antwoorden: ["Omdat de glans van God de stad verlicht", "Omdat er duizenden kaarsen branden", "Omdat het er altijd ochtend is", "Omdat de sterren extra fel schijnen"],
            correct: "Omdat de glans van God de stad verlicht",
            bijbelplaats: "Openbaring 21:23"
        },
        {
            vraag: "Een engel geeft Johannes een klein boekrolletje en zegt dat hij het moet opeten. Hoe smaakt het in zijn mond?",
            antwoorden: ["Zo zoet als honing", "Zo droog als papier", "Zo zout als zeewater", "Zo zuur als een citroen"],
            correct: "Zo zoet als honing",
            bijbelplaats: "Openbaring 10:9-10 · Ezechiël 3:3",
            uitleg: "In zijn buik werd het daarna bitter. Ook de profeet Ezechiël moest ooit een boekrol opeten, en ook die smaakte zoet als honing. Gods woord is goed, maar het brengt soms ook een zware boodschap."
        },
        {
            vraag: "Rondom Gods troon ziet Johannes vier levende wezens. Het eerste lijkt op een leeuw, het tweede op een jonge stier en het vierde op een vliegende adelaar. Waar lijkt het gezicht van het derde wezen op?",
            antwoorden: ["Een mens", "Een paard", "Een slang", "Een vis"],
            correct: "Een mens",
            bijbelplaats: "Openbaring 4:7 · Ezechiël 1:10",
            uitleg: "Ezechiël zag ook al zulke wezens. Later werden ze de tekens van de vier evangelisten: de mens voor Matteüs, de leeuw voor Marcus, de stier voor Lucas en de adelaar voor Johannes. Je ziet ze nog vaak in kerken."
        },
        {
            vraag: "De stadsmuur rust op twaalf fundamenten, en op elk fundament staat een naam gegraveerd. Van wie waren deze namen?",
            antwoorden: ["Van de twaalf apostelen", "Van de twaalf stammen van Israël", "Van de twaalf engelen", "Van de twaalf koningen"],
            correct: "Van de twaalf apostelen",
            bijbelplaats: "Openbaring 21:14",
            uitleg: "Op de poorten staan de namen van de twaalf stammen van Israël, op de fundamenten die van de twaalf apostelen. Zo horen Gods volk van het Oude en van het Nieuwe Testament samen bij de stad."
        },
        {
            vraag: "De hoofdstraat van de nieuwe stad was van zuiver goud, maar Johannes schrijft dat het er heel anders uitzag dan goud normaal doet. Waarop leek die straat?",
            antwoorden: ["Op doorzichtig glas", "Op blauw water", "Op wit marmer", "Op groen gras"],
            correct: "Op doorzichtig glas",
            bijbelplaats: "Openbaring 21:21"
        },
        {
            vraag: "De oudsten houden gouden schalen vol reukwerk vast. Johannes schrijft er meteen bij wat die schalen voorstellen. Wat stellen zij voor?",
            antwoorden: ["De gebeden van de gelovigen", "De liederen die in de hemel klinken", "De namen van de twaalf stammen", "De offers uit de oude tempel"],
            correct: "De gebeden van de gelovigen",
            bijbelplaats: "Openbaring 5:8",
            uitleg: "In de tempel werd reukwerk voor God gebrand. Ook in Psalm 141 wordt gebed vergeleken met reukwerk dat voor God opstijgt. Johannes gebruikt hetzelfde beeld: hij legt zelf uit dat de gouden schalen met reukwerk de gebeden van de gelovigen voorstellen."
        },
        {
            vraag: "De grote menigte voor de troon houdt palmtakken vast. Wat betekende dat gebaar toen?",
            antwoorden: ["Een teken van feest en overwinning", "Verdriet, zoals men vroeger bij een begrafenis takken droeg", "Dat men van ver gekomen was, als teken van de reis", "Dat men om regen vroeg in een droge tijd"],
            correct: "Een teken van feest en overwinning",
            bijbelplaats: "Openbaring 7:9",
            uitleg: "Palmtakken hoorden bij feest en overwinning. Ze werden gebruikt bij de ontvangst van overwinnaars, en ook bij het Joodse Loofhuttenfeest. In het evangelie van Johannes zwaait de menigte ook met palmtakken wanneer Jezus als koning Jeruzalem binnenkomt. De mensen voor Gods troon staan hier dus niet in rouw: ze vieren Gods overwinning."
        },
        {
            vraag: "Jezus noemt Antipas van Pergamum \"Mijn trouwe getuige\". Uit dat Griekse woord voor getuige is een Nederlands woord ontstaan. Welk Nederlands woord is dat?",
            antwoorden: ["Martelaar", "Missionaris", "Monnik", "Mysterie"],
            correct: "Martelaar",
            bijbelplaats: "Openbaring 2:13",
            uitleg: "Het Griekse woord is martys (<span class='grieks'>μάρτυς</span>), en dat betekende gewoon getuige — iemand die vertelt wat hij zelf gezien heeft, zoals voor de rechter. De eerste christenen gebruikten het voor wie over Jezus vertelde en trouw bleef, ook als dat hun leven kostte. Zo kreeg het woord later de betekenis martelaar. Antipas is daar een voorbeeld van: Jezus noemt hem Zijn trouwe getuige, en hij werd om die trouw gedood."
        },
        {
            vraag: "Jezus zegt dat Hij \"de sleutel van David\" heeft. Wat betekent dat beeld?",
            antwoorden: ["Dat Hij het gezag heeft om te openen en te sluiten", "Dat Hij de tempeldeuren iedere ochtend zelf opende", "Dat Hij alle huizen in Jeruzalem kon binnengaan", "Dat Hij de sleutel van koning Davids paleis bewaarde"],
            correct: "Dat Hij het gezag heeft om te openen en te sluiten",
            bijbelplaats: "Openbaring 3:7 · Jesaja 22:22",
            uitleg: "Een belangrijke sleutel was vroeger ook een teken van gezag. Openbaring verwijst hier naar Jesaja 22:22: iemand krijgt de sleutel van het huis van David en mag openen en sluiten. Jezus zegt daarom: wat Hij opent kan niemand sluiten, en wat Hij sluit kan niemand openen."
        },
        {
            vraag: "Johannes ziet iemand met veel \"diademen\" op Zijn hoofd. Wat was het verschil met de krans die een winnaar kreeg?",
            antwoorden: ["Een diadeem was een koninklijke hoofdband, een teken van koningschap", "Een diadeem was van hout en werd bij feesten gedragen", "Een diadeem werd van verse bloemen en blaadjes gevlochten", "Een diadeem was een versierde band die alleen bij bruiloften werd gedragen"],
            correct: "Een diadeem was een koninklijke hoofdband, een teken van koningschap",
            bijbelplaats: "Openbaring 19:12",
            uitleg: "Het Grieks gebruikt twee verschillende woorden. Stephanos (<span class='grieks'>στέφανος</span>) was onder andere de krans die een winnaar bij een wedstrijd kreeg. Diadema (<span class='grieks'>διάδημα</span>) was een koninklijke hoofdband of kroon, een teken van koningschap. In het Nederlands vertalen we beide vaak met \"kroon\", waardoor dat verschil minder zichtbaar wordt."
        },
        {
            vraag: "De gemeente van Laodicea dacht dat ze rijk was en niets nodig had. Wat raadt Jezus hun juist aan van Hem te krijgen?",
            antwoorden: ["Goud, witte kleren en zalf voor hun ogen", "Een nieuwe tempel, een kroon en een zwaard", "Brood, wijn en olijfolie", "Een huis, een akker en een kudde schapen"],
            correct: "Goud, witte kleren en zalf voor hun ogen",
            bijbelplaats: "Openbaring 3:17-18",
            uitleg: "Laodicea was een rijke stad. Na een zware aardbeving bouwden de inwoners haar met hun eigen geld weer op. De stad was bekend om haar wol, en er was een beroemde artsenschool. Juist daar zegt Jezus: wat jullie echt nodig hebben, zijn Mijn goud, Mijn kleren en Mijn zalf."
        }
    ]
};

// FIX 1: huidigeVraag en score netjes declareren bovenaan
let huidigeVraag = 0;
let score = 0;

// Onthouden welk boek en welk niveau er gekozen zijn
let gekozenBoek = null;
let gekozenNiveau = null;
let gekozenModus = "boek"; // "boek" = evangelie-quiz, "kist" = schatkist-uitdaging
let oefenModus = false;

// De actieve vragenset (wordt gevuld zodra een niveau is gekozen)
let vragen = [];

// Id van de lopende "ga naar de volgende vraag"-timer (de 2,5s feedbackpauze na
// een antwoord in een meetellende ronde). Bewaard zodat we hem kunnen stoppen
// bij het afbreken van een ronde. null = geen timer actief.
let volgendeTimer = null;

// Onthoudt of er net een antwoord was gegeven toen de speler het stop-venster
// opende; zo kunnen we bij "Doorgaan" de onderbroken doorloop hervatten.
let rondeStopPendingAdvance = false;

// XP is een momentscore per ronde van 10 vragen: begint op 0, loopt op met
// +100 per goed antwoord tot maximaal 1000. Wordt bewust NIET bewaard tussen
// sessies — elke nieuwe ronde/elk nieuw niveau begint weer op 0.
let huidigeXP = 0;
// Vraag-indexen die in de HUIDIGE ronde al beantwoord zijn. Alleen het eerste
// antwoord op een vraag telt mee voor score/XP (zie checkAntwoord); zo levert
// terugbladeren en opnieuw invullen geen extra punten op. Bij elke ronde geleegd.
let beantwoordeVragen = new Set();

// Handle van de lopende requestAnimationFrame voor het optellende XP-tellertje.
// null = geen animatie actief. Wordt geannuleerd voordat een nieuwe start en bij
// het doorschakelen, zodat er nooit twee count-ups tegelijk lopen. Puur
// presentatie — raakt de score-/XP-waarde (huidigeXP) niet aan.
let xpAnimFrame = null;

// Aantal goede antwoorden van de laatst VOLTOOIDE ronde. Bepaalt hoe vol de
// XP-balk op het startscherm staat (één tiende per goed antwoord; 10 = vol).
// Wordt in eindScherm() vastgelegd en bij "nieuw spel" weer op 0 gezet.
let laatsteRondeGoed = 0;

// Eenmalige opschoning: de oude bewaarde XP-waarde (testdata) wissen, zodat
// een kind echt vanaf 0 schildpunten begint. Idempotent — verdere reloads
// hebben geen effect omdat de sleutel daarna niet meer wordt geschreven.
localStorage.removeItem("bijbelQuizXP");

// (De oude eenmalige "prijzenkast opruimen"-opschoning is verwijderd. Die wiste
// niet-geprefixte trofee-/kist-standen en werkte daarmee de profiel-migratie
// tegen — die brengt bestaande voortgang juist behouden onder in een eerste
// profiel. Het opruimen van test-/beginstanden loopt nu volledig via het
// profielensysteem: een vers profiel heeft simpelweg nog geen voortgang.)

// =========================
// TROFEEËN
// =========================

// Volgorde van laag naar hoog — gebruikt voor cycle + voor "nooit downgraden"
const trofeeVolgorde = ["geen", "brons", "zilver", "goud"];

// Welke afbeelding hoort bij welke staat, per evangelie.
// De "geen"-stand gebruikt nu de echte (zilveren) artwork als basis; het donkere
// silhouet ontstaat via de CSS-klasse .schaduw (zie toonTrofee). Zo is er geen
// aparte schaduw-PNG meer nodig.
// Elke trofee haalt al zijn standen (geen/brons/zilver/goud) uit één
// basisafbeelding: de zilveren render. De herkleuring per stand gebeurt puur
// via globale CSS-filters (.trofee.brons/.zilver/.goud) en het silhouet via
// .trofee.schaduw. Geen src-wissel meer per stand, dus de versies kunnen nooit
// t.o.v. elkaar verschuiven.
const trofeeAfbeeldingen = {
    matteus: {
        geen: "images/matteus-zilver.webp",
        brons: "images/matteus-zilver.webp",
        zilver: "images/matteus-zilver.webp",
        goud: "images/matteus-zilver.webp"
    },
    marcus: {
        geen: "images/marcus-zilver.webp",
        brons: "images/marcus-zilver.webp",
        zilver: "images/marcus-zilver.webp",
        goud: "images/marcus-zilver.webp"
    },
    lucas: {
        geen: "images/lucas-zilver.webp",
        brons: "images/lucas-zilver.webp",
        zilver: "images/lucas-zilver.webp",
        goud: "images/lucas-zilver.webp"
    },
    johannes: {
        geen: "images/johannes-zilver.webp",
        brons: "images/johannes-zilver.webp",
        zilver: "images/johannes-zilver.webp",
        goud: "images/johannes-zilver.webp"
    }
};

// Alle bekende boek-sleutels (handig voor "alles tegelijk" loops).
const alleBoekKeys = ["matteus", "marcus", "lucas", "johannes"];

// =========================
// BIJBELSCHATKISTEN
// =========================

// Twee mogelijke toestanden per kist; later koppelen we ze aan vragen/niveaus.
const kistVolgorde = ["vergrendeld", "verdiend"];

// Welke afbeelding hoort bij welke kist-staat.
const kistAfbeeldingen = {
    brons: {
        vergrendeld: "images/kist-brons-schaduw.webp",
        verdiend: "images/kist-brons.webp"
    },
    zilver: {
        vergrendeld: "images/kist-zilver-schaduw.webp",
        verdiend: "images/kist-zilver.webp"
    },
    goud: {
        vergrendeld: "images/kist-goud-schaduw.webp",
        verdiend: "images/kist-goud.webp"
    }
};

const alleKistKeys = ["brons", "zilver", "goud"];

function getKistStatus(kistKey) {
    if (demoNiveau) return "verdiend";       // demo-modus: alles behaald tonen
    const opgeslagen = localStorage.getItem(profielSleutel(`kist_${kistKey}`));
    return kistVolgorde.includes(opgeslagen) ? opgeslagen : "vergrendeld";
}

function setKistStatus(kistKey, status) {
    if (!kistVolgorde.includes(status)) return;
    // Demo-modus: niets opslaan, alleen de weergave verversen.
    if (demoNiveau) {
        toonKist(kistKey);
        return;
    }
    localStorage.setItem(profielSleutel(`kist_${kistKey}`), status);
    toonKist(kistKey);
}

function toonKist(kistKey) {
    const status = getKistStatus(kistKey);
    const img = document.getElementById(`kist-${kistKey}`);
    const afbeeldingen = kistAfbeeldingen[kistKey];

    if (img && afbeeldingen && afbeeldingen[status]) {
        img.src = afbeeldingen[status];
    }
}

// De diamanten kist kent drie staten. Brons/zilver/goud alle drie verdiend
// opent de VRAGENPOOL: de kist wordt klikbaar (.speelbaar) maar blijft een
// donker silhouet (.vergrendeld). Pas na 10/10 in de Verborgen Schat-quiz
// valt het silhouet weg en verschijnt de volle diamant. Die twee dingen staan
// dus los van elkaar: spelen mag eerder dan verschijnen.
function werkVerborgenSchatBij() {
    const img = document.getElementById("kist-diamant");
    if (!img) return;

    img.classList.toggle("speelbaar", magVerborgenSchatSpelen());
    img.classList.toggle("vergrendeld", !isVerborgenSchatOntgrendeld());
}

// De vragenpool van de Verborgen Schat gaat open zodra alle drie de kisten
// verdiend zijn. Los van de vraag of de speler hem al gewonnen heeft.
function magVerborgenSchatSpelen() {
    return alleKistKeys.every(
        (kistKey) => getKistStatus(kistKey) === "verdiend"
    );
}

// Beginner → brons, Gevorderd → zilver, Expert → goud
const niveauNaarTrofee = {
    beginner: "brons",
    advanced: "zilver",
    expert: "goud"
};

// Boeknaam (met diakritisch teken) → korte sleutel voor localStorage / id's
const boekNaarKey = {
    "Matteüs": "matteus",
    "Marcus": "marcus",
    "Lucas": "lucas",
    "Johannes": "johannes",
    "Handelingen": "handelingen",
    "Romeinen": "romeinen",
    "1 & 2 Korintiërs": "korintiers",
    "Galaten": "galaten",
    "Efeziërs": "efeziers",
    "Filippenzen": "filippenzen",
    "Kolossenzen & Filemon": "kolossenzen_filemon",
    "1 & 2 Tessalonicenzen": "tessalonicenzen",
    "Timoteüs & Titus": "timoteus_titus",
    "Hebreeën": "hebreeen",
    "Jakobus": "jakobus",
    "Petrus & Judas": "petrus_judas",
    "Brieven van Johannes": "johannesbrieven",
    "Openbaring": "openbaring"
};

// Alle boeken die schildpunten kunnen opleveren — afgeleid uit boekNaarKey,
// zodat nieuwe boeken automatisch meetellen (één bron van waarheid).
const schildBoekKeys = Object.values(boekNaarKey);

// =========================
// DEMO-MODUS (alleen-kijken)
// Met ?demo=brons, ?demo=zilver of ?demo=goud in de URL toont het spel alle
// trofeeën en kisten als behaald op dat niveau. Het is puur een weergavelaag:
// de lees-functies (getTrofeeNiveau, leesTrofeeStand, getKistStatus) doen
// alsof, en de schrijf-functies (setTrofeeNiveau, setKistStatus) slaan
// niets op — localStorage blijft volledig onaangeroerd. Zonder geldige
// parameter verandert er niets aan het normale gedrag.
// =========================
const demoNiveau = (() => {
    const waarde = new URLSearchParams(window.location.search).get("demo");
    return ["brons", "zilver", "goud"].includes(waarde) ? waarde : null;
})();

function getTrofeeNiveau(boekKey) {
    if (demoNiveau) return demoNiveau;
    const opgeslagen = localStorage.getItem(profielSleutel(`trofee_${boekKey}`));
    return trofeeVolgorde.includes(opgeslagen) ? opgeslagen : "geen";
}

// Werkt het opgeslagen niveau alleen bij als het nieuwe niveau hoger is.
function setTrofeeNiveau(boekKey, nieuwNiveau) {
    // Demo-modus: niets opslaan, alleen de weergave verversen.
    if (demoNiveau) {
        toonTrofee(boekKey);
        return;
    }

    const huidig = getTrofeeNiveau(boekKey);

    if (trofeeVolgorde.indexOf(nieuwNiveau) > trofeeVolgorde.indexOf(huidig)) {
        localStorage.setItem(profielSleutel(`trofee_${boekKey}`), nieuwNiveau);
    }

    toonTrofee(boekKey);
}

// Toont de juiste afbeelding voor een boek op basis van het opgeslagen niveau.
// Bij "geen" (nog niets verdiend) krijgt de trofee de CSS-klasse .schaduw,
// die de zilveren basis-artwork tot een donker silhouet maakt. Zodra er een
// trofee is verdiend (brons/zilver/goud) gaat de klasse eraf en zie je de
// volle gekleurde versie.
function toonTrofee(boekKey) {
    const niveau = getTrofeeNiveau(boekKey);
    const img = document.getElementById(`trofee-${boekKey}`);
    const afbeeldingen = trofeeAfbeeldingen[boekKey];

    if (img && afbeeldingen && afbeeldingen[niveau]) {
        img.src = afbeeldingen[niveau];
        img.classList.toggle("schaduw", niveau === "geen");

        // Niveau-klasse zetten voor de oplopende glans (brons mat, zilver
        // glanzend, goud stralend). Eerst alle drie weghalen, dan de huidige
        // toevoegen; bij "geen" blijft het bij .schaduw zonder niveau-klasse.
        img.classList.remove("brons", "zilver", "goud");
        if (niveau !== "geen") {
            img.classList.add(niveau);
        }
    }
}

// =========================
// NIVEAU-VERGRENDELING (alleen in het spel, niet bij oefenen)
// =========================
//
// De niveaus gaan per evangelieboek opklimmend open op basis van de bestaande
// trofee-waarde (trofee_<boek>). Er wordt niets extra's bijgehouden.
//   Beginner : altijd open.
//   Gevorderd: open zodra er minstens brons is verdiend (Beginner gehaald).
//   Expert   : open zodra er minstens zilver is verdiend (Gevorderd gehaald).
// Omdat "nieuw spel" alle trofeeën op "geen" zet, staat daarna automatisch
// per boek alleen Beginner open.

// Minimale trofee-waarde die een niveau openzet (sleutels = interne niveaunamen).
const niveauDrempel = {
    beginner: "geen",
    advanced: "brons",
    expert: "zilver"
};

// Vriendelijke hint bij een nog vergrendeld niveau.
const niveauSlotHint = {
    advanced: "Verdien eerst Brons om Zilver te openen.",
    expert: "Verdien eerst Zilver om Goud te openen."
};

// Welke knop-class hoort bij welk niveau (binnen #niveau-scherm).
const niveauKnopClass = {
    beginner: "niveau-beginner",
    advanced: "niveau-advanced",
    expert: "niveau-expert"
};

// Staat de vergrendeling aan voor de huidige niveaukeuze? In het spel: ja.
// Een latere Oefenmodus opent het boek met { vergrendel: false } -> dan staat
// alles open.
let niveauVergrendelingActief = true;

// Is een niveau open voor het opgegeven boek, op basis van de trofee-waarde?
function isNiveauOpen(boekKey, niveau) {
    const huidig = getTrofeeNiveau(boekKey);
    return trofeeVolgorde.indexOf(huidig) >= trofeeVolgorde.indexOf(niveauDrempel[niveau]);
}

// Markeert in het niveau-scherm welke knoppen vergrendeld zijn (class
// .vergrendeld + aria-disabled). Bij uitgeschakelde vergrendeling staat alles
// open. Wist tevens een eventueel zichtbare hint.
function werkNiveauSlotenBij() {
    const boekKey = boekNaarKey[gekozenBoek];

    Object.keys(niveauKnopClass).forEach((niveau) => {
        const knop = document.querySelector(`#niveau-scherm .${niveauKnopClass[niveau]}`);
        if (!knop) return;

        const vergrendeld = niveauVergrendelingActief && boekKey
            ? !isNiveauOpen(boekKey, niveau)
            : false;

        knop.classList.toggle("vergrendeld", vergrendeld);
        knop.setAttribute("aria-disabled", vergrendeld ? "true" : "false");
    });

    const hint = document.getElementById("niveau-hint");
    if (hint) hint.textContent = "";
}

// Toont de vriendelijke hint voor een vergrendeld niveau.
function toonNiveauHint(niveau) {
    const hint = document.getElementById("niveau-hint");
    if (hint) hint.textContent = niveauSlotHint[niveau] || "";
}

// =========================
// SCHILDPUNTEN (blijvende voortgang)
// =========================
//
// Elk boek (matteus / marcus / lucas / johannes) heeft drie niveaus
// (beginner = brons, advanced = zilver, expert = goud). Een speler verdient
// één schildpunt voor een boek+niveau-combinatie ALLEEN als alle tien vragen
// van die ronde goed waren (de volle 1000 XP). Elk niveau telt maximaal
// één keer mee, dus opnieuw spelen van een al gehaald niveau levert niets
// extra op. Maximaal 3 punten per boek × 4 boeken = 12 punten op het schild.
//
// Per boek+niveau wordt in localStorage opgeslagen of het punt al verdiend
// is. Zo blijven de schildpunten behouden tussen sessies.

const niveauKeys = ["beginner", "advanced", "expert"];

function schildKey(boekKey, niveau) {
    return profielSleutel(`schildpunt_${boekKey}_${niveau}`);
}

function isSchildpuntVerdiend(boekKey, niveau) {
    return localStorage.getItem(schildKey(boekKey, niveau)) === "1";
}

function setSchildpuntVerdiend(boekKey, niveau) {
    localStorage.setItem(schildKey(boekKey, niveau), "1");
}

function tellSchildpunten() {
    let totaal = 0;
    schildBoekKeys.forEach((boekKey) => {
        niveauKeys.forEach((niveau) => {
            if (isSchildpuntVerdiend(boekKey, niveau)) totaal++;
        });
    });
    return totaal;
}

// Het getal op het schild = totaal aantal verdiende niveau-punten (0–12).
function updateSchildpuntenWeergave() {
    const el = document.getElementById("level-nummer");
    if (el) el.innerHTML = tellSchildpunten();
}

// =========================
// AVATAR + SPELERNAAM
// =========================
//
// Vier vaste Bijbelfiguren als avatar. De keuze + voornaam worden in
// localStorage bewaard, zodat ze tussen sessies behouden blijven. Op het
// startscherm tonen we de avatar, de figuurnaam (rechts van het portret) en
// de voornaam van de speler (balk onder de avatar).

const avatarNamen = {
    mozes: "Mozes",
    esther: "Ester",
    judith: "Judit",
    samuel: "Samuël",
    jozef: "Jozef",
    elia: "Elia",
    ruth: "Ruth",
    maria: "Maria",
    debora: "Debora",
    rebekka: "Rebekka"
};

// Eigen teller voor de avatarbestanden — LOS van de cache-buster in
// index.html. Een avatar houdt zijn bestandsnaam wanneer het portret wordt
// vervangen, dus zonder dit nummer blijft een bezoeker het oude portret uit
// zijn browsercache zien. Hoog op zodra er iets in images/Avatars/ verandert,
// en houd hem gelijk met de ?v= achter de avatar-URL's in index.html.
const AVATAR_VERSIE = 2;

const STANDAARD_AVATAR = "mozes";

// Introtekst per avatar, getoond in het detailvenster dat opengaat door op
// het portret in het frame linksboven te klikken (openAvatarDetail).
//
// DE TEKSTEN ZIJN REDACTIONEEL VASTGESTELD. Niet hier herschrijven of
// inkorten: de bron is kladblok/KLADBLOK-avatarbeschrijvingen.md, met daarin
// ook de vormafspraak (een alinea, een concreet beeld, geen moraal aan het
// slot) en de aandachtspunten per figuur. Wijzig daar, en neem het hier over.
//
// Los van avatarNamen gehouden: dat object koppelt een sleutel aan een kale
// weergavenaam en wordt op elf plekken als string gebruikt.
// Een videoveld kan hier later bij zonder die plekken te raken.
const avatarInfo = {
    mozes: {
        bijbelplaats: "Exodus 3",
        tekst: "Mozes hoedde de schapen van zijn schoonvader in de woestijn toen hij een struik zag branden die maar niet opbrandde. Hij liep erheen om beter te kijken, en toen klonk er een stem die hem bij zijn naam riep. Hij moest zijn sandalen uitdoen, want de grond waar hij stond was heilig."
    },
    esther: {
        bijbelplaats: "Ester 4 en 5",
        tekst: "Ester was koningin geworden, maar niemand aan het hof wist dat ze bij het Joodse volk hoorde. Toen haar volk in gevaar kwam, moest ze naar de koning — ongevraagd, en dat mocht niet. Drie dagen vastte ze, samen met haar volk. Op de derde dag trok ze haar koninklijke kleren aan en ging in de binnenhof staan, recht tegenover de koning op zijn troon."
    },
    judith: {
        bijbelplaats: "Het boek Judit",
        tekst: "Judit woonde in een stad die werd belegerd door een enorm leger. Het water raakte op en de mensen wilden zich overgeven. Zij niet. Ze trok haar rouwkleren uit, maakte zich mooi en liep de stadspoort uit, recht op het vijandelijke kamp af — en redde haar stad. Haar verhaal staat in het boek Judit, dat je niet in elke Bijbel vindt."
    },
    samuel: {
        bijbelplaats: "1 Samuël 3",
        tekst: "Samuël sliep in het heiligdom van God. Het was nog nacht: de lamp van God brandde nog. Toen hoorde hij zijn naam. Hij rende naar de oude priester Eli, maar die had niets gezegd. Ga maar slapen, zei Eli. Het gebeurde nog een keer. En nog een keer. Toen wist Eli genoeg: dit was God, die Samuël riep. Ga terug, zei hij, en als je het weer hoort, zeg dan: Spreek, Heer, Uw dienaar luistert."
    },
    jozef: {
        bijbelplaats: "Genesis 37",
        tekst: "Jozef was de lieveling van zijn vader en kreeg een prachtig kleed dat zijn broers niet kregen. Bovendien had hij dromen. In de ene bogen de bundels graan van zijn broers zich voor die van hem. In de andere bogen de zon, de maan en elf sterren voor hem. Hij vertelde ze aan zijn broers, en de tweede ook aan zijn vader. Zijn broers vonden dat niet grappig."
    },
    elia: {
        bijbelplaats: "1 Koningen 17",
        tekst: "Elia moest zich verstoppen bij de beek Kerit, ver van iedereen. Daar kreeg hij elke ochtend en elke avond eten: raven brachten hem brood en vlees, en uit de beek dronk hij. Tot op een dag de beek droogviel, omdat het al lang niet meer geregend had."
    },
    ruth: {
        bijbelplaats: "Ruth 2",
        tekst: "Ruth kwam als vreemdeling in een land waar ze niemand kende, samen met haar schoonmoeder Noömi. Ze hadden bijna niets. Dus ging Ruth het veld in om aren te rapen die de maaiers hadden laten liggen — dat mocht, want zo hoorde het volgens de Wet. Ze werkte de hele dag, en de eigenaar van het veld merkte haar op."
    },
    maria: {
        bijbelplaats: "Lucas 1",
        tekst: "Maria was een jonge vrouw en ze woonde in Nazaret, een klein dorp in Galilea. Toen stond er een engel voor haar die zei dat ze een zoon zou krijgen. Ze schrok en vroeg hoe dat kon. De engel vertelde dat de Heilige Geest over haar zou komen. En Maria zei ja."
    },
    debora: {
        bijbelplaats: "Rechters 4 en 5",
        tekst: "Debora was rechter én profetes. Ze zat onder een palmboom tussen Rama en Betel, en van heinde en ver kwamen mensen naar haar toe om hun ruzies te laten beslechten. Toen het volk in het nauw zat, riep zij Barak op om op te trekken — en na de overwinning zong ze samen met Barak het lied dat nog steeds in de Bijbel staat."
    },
    rebekka: {
        bijbelplaats: "Genesis 24",
        tekst: "Bij de bron buiten de stad kwam Rebekka water halen, haar kruik op haar schouder. Toen een vreemdeling om een slok vroeg, gaf ze hem te drinken én schepte ze water voor al zijn kamelen — dorstige dieren die liters wegdrinken. Dat ene gebaar veranderde haar hele leven: ze werd de vrouw van Isaak."
    }
};

// =========================
// PROFIELEN (meerdere spelers op één computer)
// =========================
//
// Elk kind speelt onder een eigen profiel: { id, naam, avatar }. Alle
// voortgang (trofeeën, kisten, schildpunten, verborgen schat) wordt per
// profiel bewaard onder localStorage-sleutels met de prefix speler_<id>_… ,
// zodat kinderen elkaars voortgang nooit overschrijven. Eén register
// (bkq_profielen) somt alle profielen op; bkq_actiefProfiel onthoudt wie het
// laatst speelde. Geluid (apparaatinstelling) en de trofee-afstelmodus
// (dev-tool) blijven bewust GLOBAAL — dus niet per profiel.
const PROFIELEN_KEY = "bkq_profielen";
const ACTIEF_PROFIEL_KEY = "bkq_actiefProfiel";

function leesProfielen() {
    try {
        const lijst = JSON.parse(localStorage.getItem(PROFIELEN_KEY));
        return Array.isArray(lijst) ? lijst : [];
    } catch (e) {
        return [];
    }
}

function bewaarProfielen(lijst) {
    localStorage.setItem(PROFIELEN_KEY, JSON.stringify(lijst));
}

function getActiefProfielId() {
    return localStorage.getItem(ACTIEF_PROFIEL_KEY) || "";
}

function setActiefProfielId(id) {
    localStorage.setItem(ACTIEF_PROFIEL_KEY, id);
}

function getActiefProfiel() {
    const id = getActiefProfielId();
    return leesProfielen().find((p) => p.id === id) || null;
}

// Uniek, verborgen id per profiel. crypto.randomUUID waar beschikbaar; anders
// een tijd+toeval-fallback die voor lokaal gebruik ruim uniek genoeg is.
function nieuwProfielId() {
    if (window.crypto && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    return "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// Maakt een profiel aan, voegt het toe aan het register en zet het als actief.
// Retourneert het nieuwe profiel-object.
function maakProfiel(naam, avatar) {
    const profiel = {
        id: nieuwProfielId(),
        naam: (naam || "").trim(),
        avatar: avatarNamen[avatar] ? avatar : STANDAARD_AVATAR
    };
    const lijst = leesProfielen();
    lijst.push(profiel);
    bewaarProfielen(lijst);
    setActiefProfielId(profiel.id);
    return profiel;
}

// Werkt velden (naam/avatar) van het actieve profiel bij in het register.
function updateActiefProfiel(velden) {
    const id = getActiefProfielId();
    const lijst = leesProfielen();
    const p = lijst.find((x) => x.id === id);
    if (!p) return;
    Object.assign(p, velden);
    bewaarProfielen(lijst);
}

// Sleutel voor voortgang van het ACTIEVE profiel. Zonder actief profiel valt
// dit terug op een lege prefix; dat komt alleen voor vlak vóór het eerste
// profiel bestaat en levert dan simpelweg "niets verdiend" op.
function profielSleutel(sleutel) {
    return `speler_${getActiefProfielId()}_${sleutel}`;
}

// Detecteert of er nog oude, niet-geprefixte voortgang in de browser staat —
// gebruikt om te beslissen of we bij de allereerste keer een eerste profiel
// vullen (bestaande browser) of het Nieuw-spel-scherm tonen (verse browser).
function heeftOudeVoortgang() {
    if (localStorage.getItem("bijbelQuizAvatar")) return true;
    if (localStorage.getItem("bijbelQuizSpelerNaam")) return true;
    if (localStorage.getItem("verborgenschat_voltooid")) return true;
    for (const boekKey of schildBoekKeys) {
        if (localStorage.getItem(`trofee_${boekKey}`)) return true;
        for (const niveau of niveauKeys) {
            if (localStorage.getItem(`schildpunt_${boekKey}_${niveau}`)) return true;
        }
    }
    for (const kistKey of alleKistKeys) {
        if (localStorage.getItem(`kist_${kistKey}`)) return true;
    }
    return false;
}

// Eenmalige migratie naar het profielensysteem. Draait alleen zolang er nog
// geen profielenregister is. Bestaande (niet-geprefixte) voortgang + de losse
// avatar/naam worden ondergebracht in een eerste profiel, zodat testvoortgang
// niet verdwijnt. Bij een verse browser (geen oude voortgang) doen we niets —
// dan toont de opstartlogica het Nieuw-spel-scherm om het eerste profiel te
// maken. Idempotent: zodra bkq_profielen bestaat, doet dit niets meer.
function migreerNaarProfielen() {
    if (localStorage.getItem(PROFIELEN_KEY)) return;   // al gemigreerd
    if (!heeftOudeVoortgang()) return;                 // verse browser

    const oudeAvatar = localStorage.getItem("bijbelQuizAvatar");
    const oudeNaam = localStorage.getItem("bijbelQuizSpelerNaam") || "";
    const profiel = {
        id: nieuwProfielId(),
        naam: oudeNaam,
        avatar: avatarNamen[oudeAvatar] ? oudeAvatar : STANDAARD_AVATAR
    };
    bewaarProfielen([profiel]);
    setActiefProfielId(profiel.id);

    // Bestaande voortgang overzetten naar speler_<id>_… (alleen als aanwezig).
    const verhuis = (oudeSleutel) => {
        const waarde = localStorage.getItem(oudeSleutel);
        if (waarde !== null) {
            localStorage.setItem(`speler_${profiel.id}_${oudeSleutel}`, waarde);
            localStorage.removeItem(oudeSleutel);
        }
    };
    schildBoekKeys.forEach((boekKey) => {
        verhuis(`trofee_${boekKey}`);
        niveauKeys.forEach((niveau) => verhuis(`schildpunt_${boekKey}_${niveau}`));
    });
    alleKistKeys.forEach((kistKey) => verhuis(`kist_${kistKey}`));
    verhuis("verborgenschat_voltooid");

    // De losse avatar/naam zijn nu onderdeel van het profiel geworden.
    localStorage.removeItem("bijbelQuizAvatar");
    localStorage.removeItem("bijbelQuizSpelerNaam");
}
migreerNaarProfielen();

// Avatar + naam horen bij het ACTIEVE profiel. Zonder profiel valt de avatar
// terug op de standaard en de naam op leeg (situatie vlak vóór het eerste
// profiel bestaat).
function getGekozenAvatar() {
    const p = getActiefProfiel();
    return p && avatarNamen[p.avatar] ? p.avatar : STANDAARD_AVATAR;
}

function setGekozenAvatar(avatar) {
    if (avatarNamen[avatar]) {
        updateActiefProfiel({ avatar });
    }
}

function getSpelerNaam() {
    const p = getActiefProfiel();
    return p ? (p.naam || "") : "";
}

function setSpelerNaam(naam) {
    updateActiefProfiel({ naam: (naam || "").trim() });
}

// De naam zoals die op het naambordje en in de spelerkiezer verschijnt: de
// VOLLEDIGE ingevoerde naam, inclusief spaties ("Coole Kids" blijft "Coole
// Kids"). Te lange namen worden op het bordje passend gekrompen — nooit
// halverwege een woord afgeknipt.
function getSpelerWeergaveNaam() {
    return getSpelerNaam().trim();
}

function updateAvatarWeergave() {
    const avatar = getGekozenAvatar();

    const img = document.getElementById("avatar-portret");
    if (img) {
        img.src = `images/Avatars/avatar-${avatar}.webp?v=${AVATAR_VERSIE}`;
        img.alt = avatarNamen[avatar] || "Avatar";
    }

    const figuurnaam = document.getElementById("avatar-figuurnaam");
    if (figuurnaam) figuurnaam.innerHTML = avatarNamen[avatar];

    const voornaamEl = document.getElementById("speler-voornaam");
    if (voornaamEl) {
        voornaamEl.textContent = getSpelerWeergaveNaam();
        pasVoornaamGrootteAan(voornaamEl);
    }
}

// ---------------------------------------------------------------------------
// AVATAR-DETAILVENSTER (startscherm)
// Klikken op het portret in het frame opent een schermvullend venster met dat
// portret groot en de tekst uit avatarInfo eronder. Altijd de op dat moment
// gekozen avatar; geen galerij en geen doorbladeren.
//
// Het portret is bewust NIET schermvullend: op ~85vh blijven de eerste regels
// tekst onderaan zichtbaar, zodat er aanleiding is om te scrollen. De maat
// staat in style.css (.avatar-detail-portret), niet hier.
//
// Het portret is het enige klikbare element in het frame. De wrapper
// #avatar-frame is weer kaal decor, zoals hij oorspronkelijk was; de klik
// bubbelt dus vrij door naar de document-luisteraar bovenin dit bestand, die
// het kliksignaal speelt. Niet afremmen met stopPropagation: dan opent dit
// venster als enige knop in het spel geluidloos.
// ---------------------------------------------------------------------------
function openAvatarDetail() {
    zoomHeelBeeld();
    const avatar = getGekozenAvatar();
    const info = avatarInfo[avatar];
    const overlay = document.getElementById("avatar-detail");
    if (!info || !overlay) return;

    const img = document.getElementById("avatar-detail-portret");
    if (img) {
        // Dezelfde ?v= als het frame, anders toont dit venster na een
        // portretvervanging het oude beeld uit de cache.
        img.src = `images/Avatars/avatar-${avatar}.webp?v=${AVATAR_VERSIE}`;
        img.alt = avatarNamen[avatar];
    }

    const naam = document.getElementById("avatar-detail-naam");
    if (naam) naam.textContent = avatarNamen[avatar];

    const plaats = document.getElementById("avatar-detail-plaats");
    if (plaats) plaats.textContent = info.bijbelplaats;

    const tekst = document.getElementById("avatar-detail-tekst");
    if (tekst) tekst.textContent = info.tekst;

    overlay.style.display = "block";
    overlay.scrollTop = 0;          // altijd bovenaan openen, ook na eerder scrollen

    // Focus naar de overlay, anders scrollen de pijltjestoetsen niets: het
    // browservenster scrollt alleen de container die focus heeft, en een div
    // is zonder tabindex niet focusbaar. Muiswiel en aanraking werken los
    // hiervan; dit is puur voor het toetsenbord.
    overlay.focus();
}

function sluitAvatarDetail() {
    const overlay = document.getElementById("avatar-detail");
    if (overlay) overlay.style.display = "none";

    // Focus terug naar het portret waar het venster vandaan kwam, zodat wie
    // met Enter opende niet in het niets achterblijft.
    const portret = document.getElementById("avatar-portret");
    if (portret) portret.focus();
}

function avatarDetailOpen() {
    const overlay = document.getElementById("avatar-detail");
    return !!(overlay && overlay.style.display && overlay.style.display !== "none");
}

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && avatarDetailOpen()) sluitAvatarDetail();
});

// Laat de letters van het speler-naambordje automatisch iets krimpen wanneer
// de naam te lang is voor het (brede) vak, zodat hij altijd binnen de plaat
// blijft passen. De naam mag over twee regels breken; past hij dan nog niet in
// de hoogte, dan verkleinen we de letters. De basisgrootte komt uit style.css
// (--speler-lettergrootte); we verkleinen alleen wanneer het echt nodig is.
function pasVoornaamGrootteAan(el) {
    if (!el) return;
    // We krimpen NIET met een vaste px-waarde: dat zou de vloeiende
    // basisgrootte uit style.css (calc(var(--game-breedte) * 0.01083))
    // overschrijven, waardoor de naam bij kleine vensters weer buiten het vak
    // valt. In plaats daarvan verkleinen we diezelfde vloeiende formule met een
    // factor, zodat de letters bij elke venstergrootte blijven meeschalen.
    const basis = 0.01083;             // = de CSS-basisfactor (brede vak)
    el.style.removeProperty("font-size");           // oude px-overschrijving weg
    el.style.removeProperty("--speler-lettergrootte");  // terug naar CSS-basis
    const minFactor = 0.6;             // ondergrens; brede vak kan veel tekst aan
    let factor = 1;
    // De naam breekt nu over regels (geen nowrap meer), dus te veel tekst uit
    // zich in HOOGTE. Krimp stap voor stap tot alle regels binnen de hoogte van
    // het vak passen.
    while (el.scrollHeight > el.clientHeight && factor > minFactor) {
        factor -= 0.05;
        el.style.setProperty(
            "--speler-lettergrootte",
            `calc(var(--game-breedte) * ${basis} * ${factor.toFixed(2)})`
        );
    }
}

// Tijdelijke selectie binnen het nieuw-spel-keuzescherm; pas op "Start"
// wordt deze opgeslagen en worden de schildpunten gewist.
let gekozenAvatarTijdelijk = null;

function markeerAvatarKeuze(avatar) {
    if (!avatarNamen[avatar]) return;
    gekozenAvatarTijdelijk = avatar;

    document.querySelectorAll(".avatar-keuze-btn").forEach((knop) => {
        knop.classList.toggle("avatar-gekozen", knop.dataset.avatar === avatar);
    });
}

// "Nieuw spel" opent het keuzescherm (avatar + naam + Start/Terug). Pas op
// "Start" worden de schildpunten gewist — zo verliest een per ongeluk
// geopend nieuw spel geen voortgang.
function nieuwSpel() {
    zoomHeelBeeld();
    const scherm = document.getElementById("nieuw-spel-scherm");
    if (!scherm) return;

    // Verse start: standaard-avatar geselecteerd en een leeg naamveld, zodat
    // dit scherm een NIEUW profiel maakt en niet de huidige speler voorlaadt.
    markeerAvatarKeuze(STANDAARD_AVATAR);
    const invoer = document.getElementById("speler-naam-invoer");
    if (invoer) invoer.value = "";

    // "of kies een bestaande speler" alleen tonen als er al profielen zijn.
    const bestaandLink = document.getElementById("nieuw-spel-bestaand");
    if (bestaandLink) {
        bestaandLink.style.display = leesProfielen().length > 0 ? "block" : "none";
    }

    scherm.style.display = "flex";
    verbergLevelHud();
}

function bevestigNieuwSpel() {
    const naamInvoer = document.getElementById("speler-naam-invoer");
    const naam = naamInvoer ? naamInvoer.value.trim() : "";
    const avatar = gekozenAvatarTijdelijk || STANDAARD_AVATAR;

    // Een NIEUW profiel aanmaken en meteen actief maken. Een vers profiel heeft
    // nog geen enkele voortgangssleutel, dus alle trofeeën/kisten/schildpunten
    // staan automatisch op de beginstand — er wordt niets van een bestaande
    // speler overschreven of gewist.
    maakProfiel(naam, avatar);

    // Alle weergave overzetten naar het (lege) nieuwe profiel.
    laadProfielWeergave();

    const scherm = document.getElementById("nieuw-spel-scherm");
    if (scherm) scherm.style.display = "none";
    toonLevelHud();
}

function annuleerNieuwSpel() {
    const scherm = document.getElementById("nieuw-spel-scherm");
    if (scherm) scherm.style.display = "none";
    // Bij het allereerste opstarten (nog geen profiel) mag dit scherm niet
    // zomaar weg zonder keuze; dan direct opnieuw tonen zodat er altijd een
    // speler ontstaat.
    if (!getActiefProfiel()) {
        nieuwSpel();
        return;
    }
    toonLevelHud();
}

// Vanuit het Nieuw-spel-scherm doorschakelen naar de spelerkiezer.
function kiesBestaandeSpeler() {
    const scherm = document.getElementById("nieuw-spel-scherm");
    if (scherm) scherm.style.display = "none";
    openSpelerKiezer();
}

// =========================
// SPELERKIEZER — "Wie speelt er?"
// =========================
//
// Herlaadt de volledige startscherm-weergave vanuit het ACTIEVE profiel:
// XP-balk, schildpunten, evangelie-trofeeën, kisten, verborgen schat en de
// avatar/naam linksboven. De NT-kast (scherm 2) leest zijn standen sowieso
// opnieuw bij binnenkomst, dus die volgt vanzelf.
function laadProfielWeergave() {
    laatsteRondeGoed = 0;            // XP-balk is sessie-gebonden, niet bewaard
    updateXPBalk();
    updateSchildpuntenWeergave();
    alleBoekKeys.forEach(toonTrofee);
    alleKistKeys.forEach(toonKist);
    werkVerborgenSchatBij();
    werkAlbumLantaarnBij();
    updateAvatarWeergave();
}

// Bewerk-modus van de kiezer: in deze stand betekent een tik op een profiel
// "verwijderen" (met bevestiging) in plaats van "kiezen". Bewust een aparte
// modus achter de Bewerken-knop, zodat niemand per ongeluk verwijdert tijdens
// het gewone kiezen.
let kiezerBewerkModus = false;

// Opent "Wie speelt er?": alle profielen als aanklikbare avatar+naam, plus de
// knoppen "+ Nieuw", "Bewerken" en "Terug". Bouwt de lijst live op uit het
// register. behoudModus = true laat de bewerk-modus staan (na een verwijdering);
// standaard (vanuit het profiel of de link) openen we in de gewone kiesstand.
function openSpelerKiezer(behoudModus) {
    zoomHeelBeeld();
    const scherm = document.getElementById("speler-kiezer-scherm");
    const lijst = document.getElementById("speler-kiezer-lijst");
    if (!scherm || !lijst) return;

    if (!behoudModus) kiezerBewerkModus = false;

    lijst.innerHTML = "";
    const actiefId = getActiefProfielId();

    leesProfielen().forEach((p) => {
        const knop = document.createElement("button");
        knop.type = "button";
        knop.className = "avatar-keuze-btn"
            + (p.id === actiefId && !kiezerBewerkModus ? " avatar-gekozen" : "")
            + (kiezerBewerkModus ? " verwijder-modus" : "");
        knop.addEventListener("click", () => {
            if (kiezerBewerkModus) vraagProfielVerwijderen(p.id);
            else kiesProfiel(p.id);
        });

        const avatar = avatarNamen[p.avatar] ? p.avatar : STANDAARD_AVATAR;
        const img = document.createElement("img");
        img.src = `images/Avatars/avatar-${avatar}.webp?v=${AVATAR_VERSIE}`;
        img.alt = p.naam || avatarNamen[avatar];

        const naam = document.createElement("span");
        const naamTekst = (p.naam || "").trim();
        naam.textContent = naamTekst || avatarNamen[avatar];

        knop.appendChild(img);
        knop.appendChild(naam);

        // In bewerk-modus een rood prullenbak-badge op de tegel als teken dat
        // tikken hier verwijdert. De badge vangt zelf geen klik (pointer-events
        // none in CSS); de tegel handelt de klik af.
        if (kiezerBewerkModus) {
            const badge = document.createElement("span");
            badge.className = "verwijder-badge";
            badge.textContent = "🗑";
            badge.setAttribute("aria-hidden", "true");
            knop.appendChild(badge);
        }

        lijst.appendChild(knop);
    });

    // Kop/hint en de knoppen naar de juiste modus zetten.
    const hint = document.getElementById("speler-kiezer-hint");
    if (hint) {
        hint.textContent = kiezerBewerkModus
            ? "Tik op een speler om die te verwijderen"
            : "Kies je speler";
    }
    const bewerkKnop = document.getElementById("speler-kiezer-bewerk");
    if (bewerkKnop) bewerkKnop.textContent = kiezerBewerkModus ? "Klaar" : "✎ Bewerken";
    // "+ Nieuw" is in bewerk-modus niet logisch; dan verbergen.
    const nieuwKnop = document.getElementById("speler-kiezer-nieuw");
    if (nieuwKnop) nieuwKnop.style.display = kiezerBewerkModus ? "none" : "block";

    scherm.style.display = "flex";
    verbergLevelHud();
}

// Wisselt tussen kiezen en bewerken (verwijderen). Herbouwt de lijst met behoud
// van de nieuwe modus.
function toggleKiezerBewerken() {
    kiezerBewerkModus = !kiezerBewerkModus;
    openSpelerKiezer(true);
}

// Een bestaand profiel kiezen: actief maken, alle weergave verversen, sluiten.
function kiesProfiel(id) {
    if (!leesProfielen().some((p) => p.id === id)) return;
    setActiefProfielId(id);
    laadProfielWeergave();
    const scherm = document.getElementById("speler-kiezer-scherm");
    if (scherm) scherm.style.display = "none";
    toonLevelHud();
}

function sluitSpelerKiezer() {
    const scherm = document.getElementById("speler-kiezer-scherm");
    if (scherm) scherm.style.display = "none";
    toonLevelHud();
}

// "+ Nieuw" in de spelerkiezer: sluit de kiezer en open het Nieuw-spel-scherm.
function nieuwProfielVanuitKiezer() {
    const scherm = document.getElementById("speler-kiezer-scherm");
    if (scherm) scherm.style.display = "none";
    nieuwSpel();
}

// =========================
// SPELER VERWIJDEREN (met bevestiging)
// =========================
//
// Alleen bereikbaar via de bewerk-modus van de kiezer. Toont eerst een
// bevestigingsscherm met de naam erin; pas "Verwijderen" (rood) wist het
// profiel én al zijn voortgang. "Annuleren" (neutraal) doet niets.
let teVerwijderenProfielId = null;

function vraagProfielVerwijderen(id) {
    const p = leesProfielen().find((x) => x.id === id);
    if (!p) return;
    teVerwijderenProfielId = id;

    const naam = (p.naam || "").trim() || avatarNamen[p.avatar] || "deze speler";
    const tekst = document.getElementById("verwijder-speler-tekst");
    if (tekst) {
        tekst.textContent = `Weet je zeker dat je ${naam} wilt verwijderen? `
            + `Alle trofeeën van ${naam} gaan dan weg.`;
    }
    const scherm = document.getElementById("verwijder-speler-scherm");
    if (scherm) scherm.style.display = "flex";
}

function annuleerProfielVerwijderen() {
    teVerwijderenProfielId = null;
    const scherm = document.getElementById("verwijder-speler-scherm");
    if (scherm) scherm.style.display = "none";
}

function bevestigProfielVerwijderen() {
    const id = teVerwijderenProfielId;
    teVerwijderenProfielId = null;
    const dialoog = document.getElementById("verwijder-speler-scherm");
    if (dialoog) dialoog.style.display = "none";
    if (!id) return;

    // Alle voortgang-sleutels van dit profiel wissen (speler_<id>_…).
    const prefix = `speler_${id}_`;
    const teWissen = [];
    for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf(prefix) === 0) teWissen.push(k);
    }
    teWissen.forEach((k) => localStorage.removeItem(k));

    // Uit het register verwijderen.
    const lijst = leesProfielen().filter((p) => p.id !== id);
    bewaarProfielen(lijst);

    // Was dit de actieve speler? Dan overschakelen naar een andere (of geen)
    // en de startscherm-weergave meteen bijwerken.
    if (getActiefProfielId() === id) {
        if (lijst.length > 0) {
            setActiefProfielId(lijst[0].id);
            laadProfielWeergave();
        } else {
            setActiefProfielId("");
        }
    }

    if (lijst.length === 0) {
        // Geen spelers meer over → kiezer sluiten en een nieuw profiel laten
        // aanmaken, zodat er altijd een speler ontstaat.
        kiezerBewerkModus = false;
        const kiezer = document.getElementById("speler-kiezer-scherm");
        if (kiezer) kiezer.style.display = "none";
        nieuwSpel();
    } else {
        // Kiezer opnieuw opbouwen; in bewerk-modus blijven zodat je desgewenst
        // meer spelers kunt opruimen.
        openSpelerKiezer(true);
    }
}

// Opstart: is er een actief profiel, dan direct het startscherm met dat
// profiel. Is er nog geen enkel profiel (verse browser), dan het Nieuw-spel-
// scherm om er een aan te maken.
function initProfielOpstart() {
    if (getActiefProfiel()) {
        laadProfielWeergave();
    } else {
        nieuwSpel();
    }
}

function verbergLevelHud() {
    const levelHud = document.getElementById("level-hud");
    if (levelHud) {
        levelHud.style.display = "none";
    }
}

function toonLevelHud() {
    const levelHud = document.getElementById("level-hud");
    if (levelHud) {
        levelHud.style.display = "block";
    }
}

// Klik op een boek -> eerst het niveaukeuze-scherm tonen (nog niet de quiz).
// In het spel is { vergrendel: true } (standaard): niveaus gaan opklimmend open
// op basis van de trofee-waarde. Een latere Oefenmodus roept dit aan met
// { vergrendel: false } zodat alle niveaus open staan.
function openBoek(boekNaam, { vergrendel = true, oefen = false } = {}) {
    zoomHeelBeeld();
    oefenModus = oefen;
    gekozenBoek = boekNaam;
    niveauVergrendelingActief = vergrendel;

    const niveauScherm = document.getElementById("niveau-scherm");
    const niveauTitel = document.getElementById("niveau-boek-titel");

    if (niveauTitel) {
        niveauTitel.innerHTML = boekNaam;
    }

    // Sloten bijwerken vóór het tonen, zodat het scherm meteen klopt.
    werkNiveauSlotenBij();

    niveauScherm.style.display = "flex";

    // HUD verbergen tijdens de niveaukeuze
    verbergLevelHud();
}

// Pakt willekeurig maximaal `aantal` vragen uit een pool, zonder de
// oorspronkelijke vragenData te wijzigen. Husselt een kopie (Fisher-Yates)
// en pakt er dan `aantal` uit, waarbij dezelfde vraagtekst nooit twee keer
// wordt gekozen. In de schatkist-modus voegt alleVragenVoorNiveau() alle
// boeken samen, en sommige boeken delen bewust een vraag (bijv. dezelfde
// vraag terecht in zowel Matteüs als Marcus). Zonder deze filter zou zo'n
// vraag dubbel in één quiz kunnen belanden. Is de pool na ontdubbelen kleiner
// dan `aantal`, dan komen alle unieke vragen terug, in willekeurige volgorde.
function kiesWillekeurigeVragen(pool, aantal) {
    const kopie = [...pool];
    for (let i = kopie.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [kopie[i], kopie[j]] = [kopie[j], kopie[i]];
    }
    const gekozen = [];
    const gezien = new Set();
    for (const vraag of kopie) {
        if (gezien.has(vraag.vraag)) continue;
        gezien.add(vraag.vraag);
        gekozen.push(vraag);
        if (gekozen.length === aantal) break;
    }
    return gekozen;
}

// Keuze van een niveau -> hier start pas de echte quiz
function kiesNiveau(niveau) {
    // In het spel: een nog vergrendeld niveau start niet, maar toont een hint.
    const boekKey = boekNaarKey[gekozenBoek];
    if (niveauVergrendelingActief && boekKey && !isNiveauOpen(boekKey, niveau)) {
        toonNiveauHint(niveau);
        return;
    }

    gekozenNiveau = niveau;
    gekozenModus = "boek";
    // Gewone quiz: 10 willekeurige vragen uit de pool. Oefenmodus: ALLE vragen
    // van dit boek+niveau, zodat een kind een lastige set helemaal kan doorwerken
    // (bijv. Lucas expert). kiesWillekeurigeVragen ontdubbelt en husselt; door de
    // poollengte als aantal mee te geven, komen in oefenmodus alle unieke vragen
    // in willekeurige volgorde terug. Elk met gehusselde antwoordopties (het juiste
    // antwoord wordt op tekstwaarde herkend, dus husselen blijft veilig). Map naar
    // nieuwe objecten zodat vragenData niet gemuteerd wordt.
    const oefenPool = vragenData[gekozenBoek][niveau];
    const aantalVragen = oefenModus ? oefenPool.length : 10;
    vragen = kiesWillekeurigeVragen(oefenPool, aantalVragen).map((v) => ({
        ...v,
        antwoorden: husselArray(v.antwoorden)
    }));

    // Niveaukeuze sluiten
    document.getElementById("niveau-scherm").style.display = "none";

    // Quiz openen
    const quizScherm = document.getElementById("quiz-scherm");
    quizScherm.style.display = "flex";

    // Titel toont "Boek – Niveau", bijv. "Matteüs – Beginner"
    const quizTitle = document.getElementById("quiz-title");
    if (quizTitle) {
        quizTitle.innerHTML = boekNiveauTitel(gekozenBoek, niveau);
    }

    // HUD verbergen tijdens de quiz
    verbergLevelHud();

    huidigeVraag = 0;
    score = 0;
    huidigeXP = 0;
    beantwoordeVragen.clear();

    updateXPBalk();
    laadVraag();
}

// =========================================================================
// DE METGEZELLEN — losse pool met bewust extreem moeilijke naamvragen.
// Staat OPZETTELIJK buiten vragenData: alleVragenVoorNiveau() loopt over
// vragenData en zou deze vragen anders naar de schatkisten laten lekken.
// Nog niet aan de UI gekoppeld; wacht op de Hemeltrap-ruimte.
// =========================================================================
const metgezellenVragen = [
    {
        vraag: "De brief aan Filemon gaat over een slaaf van Filemon, die bij Paulus tot geloof was gekomen. Hoe heette hij?",
        antwoorden: ["Onesimus", "Epafroditus", "Tychikus", "Demas"],
        correct: "Onesimus",
        bijbelplaats: "Filemon 10"
    },
    {
        vraag: "Welke trouwe medewerker zou de Kolossenzen al het nieuws over Paulus komen vertellen?",
        antwoorden: ["Tychikus", "Epafras", "Lucas", "Demas"],
        correct: "Tychikus",
        bijbelplaats: "Kolossenzen 4:7-9",
        uitleg: "Tychikus bracht de brief naar Kolosse. Onesimus reisde met hem mee, en samen zouden ze vertellen hoe het met Paulus ging."
    },
    {
        vraag: "Paulus noemt een medewerker die \"samen met hem gevangenzit\". Wie was dat?",
        antwoorden: ["Aristarchus", "Lucas", "Tychikus", "Onesimus"],
        correct: "Aristarchus",
        bijbelplaats: "Kolossenzen 4:10 · Handelingen 20:4; 27:2",
        uitleg: "Aristarchus kwam uit Tessalonica en reisde vaak met Paulus mee. Hij zat ook op het schip naar Rome dat schipbreuk leed."
    },
    {
        vraag: "Aan het begin van de brief aan Filemon worden naast Filemon nog twee mensen bij naam genoemd. Wie zijn dat?",
        antwoorden: ["Apfia en Archippus", "Maria en Jozef", "Lydia en Lucas", "Priscilla en Aquila"],
        correct: "Apfia en Archippus",
        bijbelplaats: "Filemon 2"
    },
    {
        vraag: "Johannes schreef zijn derde brief aan een man die gastvrij was voor rondreizende gelovigen. Hoe heette hij?",
        antwoorden: ["Gajus", "Petrus", "Lucas", "Marcus"],
        correct: "Gajus",
        bijbelplaats: "3 Johannes 1, 5-8"
    },
    {
        vraag: "In zijn derde brief schrijft Johannes over een man in de gemeente die graag de eerste wilde zijn. Hij wilde niet naar Johannes luisteren en weigerde rondreizende gelovigen te ontvangen. Hoe heette hij?",
        antwoorden: ["Diotrefes", "Demetrius", "Gajus", "Timoteüs"],
        correct: "Diotrefes",
        bijbelplaats: "3 Johannes 9"
    },
    {
        vraag: "In zijn derde brief noemt Johannes nóg een goede man, over wie iedereen alleen maar goeds zegt. Hoe heet hij?",
        antwoorden: ["Demetrius", "Diotrefes", "Gajus", "Theofilus"],
        correct: "Demetrius",
        bijbelplaats: "3 Johannes 12"
    },
    {
        vraag: "Timoteüs had het geloof thuis meegekregen van zijn oma en zijn moeder. Hoe heetten zij?",
        antwoorden: ["Loïs en Eunike", "Maria en Marta", "Sara en Rebekka", "Ruth en Naomi"],
        correct: "Loïs en Eunike",
        bijbelplaats: "2 Timoteüs 1:5"
    },
    {
        vraag: "Een medewerker had Paulus in de steek gelaten omdat hij meer van de wereld hield. Wie was deze medewerker?",
        antwoorden: ["Demas", "Lucas", "Timoteüs", "Titus"],
        correct: "Demas",
        bijbelplaats: "2 Timoteüs 4:10"
    },
    {
        vraag: "Paulus noemt twee mannen die met hun verkeerde leer het geloof van anderen aan het wankelen brachten. Wie waren deze twee mannen?",
        antwoorden: ["Hymeneüs en Filetus", "Demas en Alexander", "Jakobus en Johannes", "Paulus en Barnabas"],
        correct: "Hymeneüs en Filetus",
        bijbelplaats: "2 Timoteüs 2:17-18",
        uitleg: "Ze leerden dat de opstanding van de doden al voorbij was. Daardoor raakten sommige gelovigen in de war."
    },
    {
        vraag: "Paulus waarschuwt voor één man, een kopersmid, die hem veel kwaad deed. Hoe heette hij?",
        antwoorden: ["Alexander", "Demas", "Lucas", "Titus"],
        correct: "Alexander",
        bijbelplaats: "2 Timoteüs 4:14-15",
        uitleg: "Paulus neemt geen wraak: hij laat het oordeel aan de Heer over. Wel waarschuwt hij Timoteüs om voor deze man op te passen."
    },
    {
        vraag: "Wie bracht namens de gelovigen in Filippi een gift naar Paulus?",
        antwoorden: ["Epafroditus", "Epafras", "Tychikus", "Lydia"],
        correct: "Epafroditus",
        bijbelplaats: "Filippenzen 4:18 · Kolossenzen 4:12",
        uitleg: "Let goed op de namen. Epafras kwam uit Kolosse, Epafroditus werd door de gelovigen in Filippi gestuurd. Ze lijken op elkaar, maar het zijn twee verschillende mannen."
    },
    {
        vraag: "Paulus noemt Silvanus als een van zijn medeafzenders. In het boek Handelingen heeft Silvanus een kortere naam. Welke naam is dat?",
        antwoorden: ["Silas", "Simeon", "Saulus", "Sosthenes"],
        correct: "Silas",
        bijbelplaats: "1 Tessalonicenzen 1:1 · Handelingen 15:40; 16:25",
        uitleg: "Silvanus en Silas zijn twee vormen van dezelfde naam. Silas reisde met Paulus mee en zat samen met hem in de gevangenis in Filippi."
    }
];

// Combineert alle vragen van één niveau uit alle boeken tot één kistpool.
// Vragen met kist: false blijven buiten de kisten. Dat zijn vragen die alleen
// binnen de boekmodus te begrijpen zijn, bijvoorbeeld omdat ze verwijzen naar
// "deze brief" — in de kist weet de speler niet welk boek dat is, en de
// boeknaam toevoegen zou het antwoord verklappen.
function alleVragenVoorNiveau(niveau) {
    let pool = [];
    for (const boek in vragenData) {
        if (vragenData[boek][niveau]) {
            pool = pool.concat(
                vragenData[boek][niveau].filter(v => v.kist !== false)
            );
        }
    }
    return pool;
}

// Start een schatkist-uitdaging: 10 willekeurige vragen uit de gecombineerde
// pool van alle evangeliën op dit niveau. Bij 10/10 verdient de speler de kist.
function openSchatkist(niveau) {
    zoomHeelBeeld();
    oefenModus = false;
    gekozenModus = "kist";
    gekozenBoek = null;
    gekozenNiveau = niveau;

    vragen = kiesWillekeurigeVragen(alleVragenVoorNiveau(niveau), 10).map((v) => ({
        ...v,
        antwoorden: husselArray(v.antwoorden)
    }));

    document.getElementById("niveau-scherm").style.display = "none";
    const quizScherm = document.getElementById("quiz-scherm");
    quizScherm.style.display = "flex";

    const kistKleur = niveauNaarTrofee[niveau]; // brons / zilver / goud
    const kistTitels = {
        brons: "Bronzen Schatkist",
        zilver: "Zilveren Schatkist",
        goud: "Gouden Schatkist"
    };
    const quizTitle = document.getElementById("quiz-title");
    if (quizTitle) {
        quizTitle.innerHTML = kistTitels[kistKleur] || "Schatkist";
    }

    verbergLevelHud();

    huidigeVraag = 0;
    score = 0;
    huidigeXP = 0;
    beantwoordeVragen.clear();

    updateXPBalk();
    laadVraag();
}

// =========================
// VERBORGEN SCHAT — speelbaar met (voorlopig) één testvraag
// Hergebruikt volledig de bestaande quiz-machinerie (laadVraag/checkAntwoord/
// gaNaarVolgende/terugNaarStartscherm). Nog géén beloning-/trofee-/10-goed-
// logica; dat komt later. Raakt de win-logica niet aan.
// =========================

// De Verborgen Schat-vragen. Bij elke start worden zowel de vraagvolgorde als de
// antwoordvolgorde gehusseld (zie openVerborgenSchat). De bron staat in
// 'bijbelplaats' en verschijnt na het antwoorden via checkAntwoord().
const verborgenSchatVragen = [
    {
        vraag: "Toen Petrus 's nachts door een engel uit de gevangenis was bevrijd, klopte hij aan bij een huis waar veel gelovigen samen baden. Het meisje Rhode was zo blij dat ze vergat de deur open te doen. Het huis was van een vrouw die Maria heette. Wie was haar zoon?",
        antwoorden: ["Johannes Marcus", "Barnabas", "Silas", "Timoteüs"],
        correct: "Johannes Marcus",
        bijbelplaats: "Handelingen 12:12-16 · Kolossenzen 4:10",
        reveal: "Johannes Marcus is volgens de overlevering de schrijver van het evangelie van Marcus. Hij ging later mee op reis met Paulus en met zijn neef Barnabas. In het huis van zijn moeder kwamen de gelovigen in Jeruzalem samen om te bidden. Petrus wist dus precies waar hij midden in de nacht naartoe moest.",
        catecheseId: "het-huis-waar-petrus-aanklopte"
    },
    {
        vraag: "Het getal zeven komt overal voor in Openbaring (zeven gemeenten, zegels, bazuinen). Waar staat zeven symbolisch voor?",
        antwoorden: ["Geluk, zoals mensen dat nu van het getal zeven zeggen", "Het aantal apostelen", "Volheid of compleetheid", "De zeven dagen van de week"],
        correct: "Volheid of compleetheid",
        bijbelplaats: "Genesis 2:2-3 · Openbaring 1:4",
        reveal: "Zeven is het getal van compleetheid. Dat begint al op de eerste bladzijde van de Bijbel: in zes dagen maakt God de wereld, en op de zevende is alles af. Johannes gebruikt het getal daarna overal in Openbaring: zeven gemeenten, zeven zegels, zeven bazuinen, zeven schalen, zeven sterren. Het getal zeven komt er meer dan vijftig keer in voor. De zeven gemeenten waren echte gemeenten, die hij bij naam noemt. Maar veel uitleggers zien er ook een beeld in van het geheel: alle gemeenten, de hele wereld, van begin tot eind.",
        catecheseId: "waar-staat-het-getal-zeven-symbolisch-vo"
    },
    {
        vraag: 'In Openbaring en in het boek Daniël komt de geheimzinnige uitdrukking "een tijd, tijden en een halve tijd" voor. Welke tijdsduur wordt daarmee bedoeld?',
        antwoorden: ["Zeven jaar", "Drieënhalf jaar", "Drie en een halve dag", "Duizend jaar"],
        correct: "Drieënhalf jaar",
        bijbelplaats: "Openbaring 11:2-3; 12:14 · Daniël 7:25",
        reveal: "Een tijd is een jaar, tijden zijn twee jaar, en een halve tijd is een half jaar: samen drieënhalf jaar. Het bijzondere is dat Openbaring diezelfde periode ook op twee andere manieren opschrijft: 42 maanden en 1260 dagen. Drie keer hetzelfde, steeds anders geteld. En let op het getal: drieënhalf is precies de helft van zeven, het getal van compleetheid. Veel uitleggers zien daarin een boodschap: de moeilijke tijd is echt zwaar, maar hij is half, niet heel. Hij duurt niet eeuwig. Wanneer die tijd precies valt, daarover denken christenen heel verschillend.",
        catecheseId: "wat-betekent-een-tijd-tijden-en-een-halv"
    },
    {
        vraag: "In Openbaring ziet Johannes vier levende wezens rond Gods troon: een leeuw, een jonge stier, een mens en een adelaar. Uit het visioen van welke profeet komt dit beeld oorspronkelijk?",
        antwoorden: ["Jesaja", "Ezechiël", "Daniël", "Jeremia"],
        correct: "Ezechiël",
        bijbelplaats: "Ezechiël 1:10 · Openbaring 4:7",
        reveal: "Ezechiël zag bij een rivier in Babylonië vier wezens met vier gezichten: een mens, een leeuw, een stier en een adelaar. Bijna zevenhonderd jaar later ziet Johannes ze terug rond Gods troon, maar anders: bij Ezechiël heeft elk wezen vier gezichten, bij Johannes heeft elk wezen er één. Christenen zijn die vier later gaan verbinden met de vier evangelisten, en zo kwamen ze in kerken terecht: op glas-in-loodramen, boven deuren en op oude boekbanden. De verdeling die in onze kerken het bekendst werd, kennen we vooral van de kerkvader Hiëronymus: de mens bij Matteüs, de leeuw bij Marcus, de stier bij Lucas en de adelaar bij Johannes. Kijk maar eens omhoog als je in een oude kerk staat.",
        catecheseId: "waar-komen-de-vier-levende-wezens-vandaa"
    },
    {
        vraag: "Aan het einde van Openbaring ziet Johannes een schitterende stad uit de hemel neerdalen, waar God voorgoed bij de mensen woont. Hoe heet die stad?",
        antwoorden: ["Het hemelse Babylon", "Het nieuwe Eden", "De gouden tempel", "Het nieuwe Jeruzalem"],
        correct: "Het nieuwe Jeruzalem",
        bijbelplaats: "Openbaring 21:2, 16, 22 · 1 Koningen 6:20",
        reveal: "Even verderop meet een engel de stad op, en dan blijkt ze een kubus te zijn: even lang als breed als hoog. Die vorm bestond al eerder. In de tempel had één ruimte precies die maat: het allerheiligste, waar God woonde en waar maar één keer per jaar iemand binnen mocht. In het nieuwe Jeruzalem heeft de hele stad die vorm. Johannes ziet er dan ook geen tempel meer, want God zelf en het Lam zijn de tempel. Er is geen aparte heilige kamer meer: God woont midden tussen de mensen.",
        catecheseId: "het-nieuwe-jeruzalem"
    },
    {
        vraag: "Marcus heeft een opvallende manier van vertellen: hij begint een verhaal, schuift er een ánder verhaal tussen, en keert dan terug naar het eerste. Dat doet hij vaker — bijvoorbeeld bij Jaïrus en de zieke vrouw, en bij de vijgenboom en de tempel. Geleerden gaven deze stijl een grappige bijnaam. Welke bijnaam is dat?",
        antwoorden: ["De trappen-techniek", "De sandwich-techniek", "De brug-techniek", "De ketting-techniek"],
        correct: "De sandwich-techniek",
        bijbelplaats: "Marcus 5:21-43; 11:12-25",
        reveal: "Het mooiste zit 'm in het midden: net als bij een echte sandwich draait het om het beleg. Het verhaal dát Marcus ertussen schuift, is meestal waar het hem om te doen is — het verhaal eromheen, dat in tweeën is geknipt, helpt je dat te begrijpen. Met een moeilijk woord heet dit intercalatie.",
        catecheseId: "verborgen-patronen-sandwich"
    },
    {
        vraag: "In Johannes 21 vangen de leerlingen na de opstanding precies 153 grote vissen, en het volle net scheurt niet. De kerkvader Hiëronymus schrijft dat kenners van vissen precies zoveel soorten onderscheidden. Welke verborgen boodschap zag hij daarin?",
        antwoorden: [
            "De blijde boodschap mag aan alle volken gebracht worden",
            "De boodschap is alleen voor het volk Israël",
            "Het getal staat voor 153 wonderen van Jezus",
            "Het getal telt de jaren tot Jezus' terugkomst"
        ],
        correct: "De blijde boodschap mag aan alle volken gebracht worden",
        bijbelplaats: "Johannes 21:11 · Hiëronymus, commentaar op Ezechiël 47",
        reveal: "153 vissen, en het net scheurt niet! De kerkvader Hiëronymus vertelt dat kenners van vissen precies zoveel soorten onderscheidden: van elke soort zat er dus een in het net. De verborgen boodschap die hij daarin zag: het goede nieuws is voor álle volken. Niet iedereen las het zo. Augustinus telde 1 + 2 + 3 en zo verder tot 17, en kwam ook precies op 153 uit. De oude uitleggers zochten allemaal iets achter dat getal, maar niet allemaal hetzelfde.",
        catecheseId: "verborgen-getallen-153"
    },
    {
        vraag: "De brieven van Paulus staan in de Bijbel niet op volgorde van wanneer hij ze schreef. Waarop is hun volgorde ongeveer gebaseerd?",
        antwoorden: [
            "Op lengte: van de langste brief naar de kortste",
            "Op de afstand van de stad tot Jeruzalem",
            "Op de alfabetische volgorde van de namen",
            "Op hoe belangrijk de brieven zijn"
        ],
        correct: "Op lengte: van de langste brief naar de kortste",
        bijbelplaats: "algemeen · 1 Korintiërs 15:9 · Efeziërs 3:8 · 1 Timoteüs 1:15",
        reveal: "Wist je dit? Omdat de brieven op lengte staan en niet op tijd, zie je iets moois pas als je ze op volgorde van schrijven leest. Dan noemt Paulus zichzelf telkens kleiner: eerst \"de minste van de apostelen\" (1 Korintiërs), later \"de allerminste van alle gelovigen\" (Efeziërs), en aan het eind \"de grootste van de zondaars\" (1 Timoteüs). Hoe dichter Paulus bij God leefde, hoe kleiner hij zichzelf maakte.",
        catecheseId: "verborgen-patronen-paulus-brieven"
    },
    {
        vraag: "Bij Jezus' arrestatie sloeg Petrus met een zwaard het oor af van Malchus, de dienaar van de hogepriester. Wat gebeurde er daarna?",
        antwoorden: [
            "Jezus raakte het oor aan en genas de man die Hem kwam arresteren",
            "Petrus werd meteen gevangengenomen en pas de volgende dag vrijgelaten",
            "De soldaten sloegen Petrus neer en bonden hem vast",
            "Jezus beval Petrus dat hij weg moest gaan"
        ],
        correct: "Jezus raakte het oor aan en genas de man die Hem kwam arresteren",
        bijbelplaats: "Matteüs 26:51 · Marcus 14:47 · Lucas 22:50-51 · Johannes 18:10 · Kolossenzen 4:14",
        reveal: "Dit is de laatste genezing van Jezus vóór het kruis, en de man die Hij geneest, was gekomen om Hem op te pakken. Bijzonder is ook wie wat vertelt. Matteüs, Marcus en Lucas schrijven alleen dat iemand toesloeg, zonder namen. Johannes is de enige die zegt dat het Petrus was en dat de dienaar Malchus heette. En Lucas, die door Paulus \"de geliefde arts\" wordt genoemd, is de enige die vertelt dat Jezus het oor aanraakte en genas."
    },
    {
        vraag: "Het boek Hebreeën dankt zijn naam aan een oud woord. Wat betekent \"Hebreeën\"?",
        antwoorden: ["Een oude aanduiding voor het Joodse volk", "De inwoners van de stad Hebron", "Mensen die in tenten woonden", "De priesters die in de tempel dienden"],
        correct: "Een oude aanduiding voor het Joodse volk",
        bijbelplaats: "Genesis 14:13 · Filippenzen 3:5",
        reveal: "Hebreeën is een oude naam voor het Joodse volk; je komt hem al tegen bij Abraham. In de tijd van het Nieuwe Testament was het nog een erenaam: in zijn brief aan de Filippenzen noemt Paulus zichzelf \"een Hebreeër uit de Hebreeën\". De titel boven de brief is er later boven gezet, want de brief zelf noemt nergens aan wie hij gericht is. Wie de brief leest, begrijpt wel waarom die naam gekozen is: het gaat bladzijden lang over de tempel, de offers en het priesterschap."
    },
    {
        vraag: "Veel mensen hebben gehoord dat \"het oog van de naald\" een klein poortje in Jeruzalem was, waar een kameel alleen doorheen kon als hij eerst zijn bagage aflegde. Wat blijkt er als je de oudste christelijke uitleggers erop naslaat?",
        antwoorden: ["Zij bespreken deze tekst uitgebreid, maar noemen nergens een poort", "Zij beschrijven precies waar de poort in de stadsmuur stond", "Zij schrijven dat de poort in hun eigen tijd al was afgebroken", "Zij vertellen dat Jezus zelf die poort vaak gebruikte"],
        correct: "Zij bespreken deze tekst uitgebreid, maar noemen nergens een poort",
        bijbelplaats: "Marcus 10:25-27 · Origenes, Chrysostomus en Augustinus over deze tekst",
        reveal: "Het poortje-verhaal klinkt mooi, maar het duikt pas veel later op. De oudste vermelding die we kennen is een korte aantekening uit de middeleeuwen, ruim duizend jaar na Jezus. Wat Jezus juist bedoelde, is dat het beeld ónmogelijk is: een enorme kameel die door een piepklein naaldgaatje moet. Dat kán niet, en dat is precies de bedoeling. De leerlingen schrikken en vragen: wie kan er dan nog gered worden? Jezus antwoordt: bij mensen is dit onmogelijk, maar bij God is alles mogelijk.",
        catecheseId: "het-oog-van-de-naald"
    },
    {
        vraag: "Paulus dicteerde zijn brieven meestal aan een schrijver. In de brief aan de Romeinen doet die schrijver iets bijzonders: hij groet de lezers even zelf. Hoe heette hij?",
        antwoorden: ["Tertius", "Timoteüs", "Lucas", "Silvanus"],
        correct: "Tertius",
        bijbelplaats: "Romeinen 16:22",
        reveal: "Midden in de rij groeten staat ineens een zin in de ik-vorm van iemand anders: \"Ik, Tertius, die deze brief geschreven heb, groet u.\" Even kijkt de man achter de pen om het hoekje. Schrijven was vakwerk: je zat gebogen over een vel papyrus, met een rietpen en inkt, en je schreef op wat de ander hardop zei. Paulus dicteerde, Tertius schreef, en aan het eind mocht hij zelf ook iets zeggen."
    },
    {
        vraag: "Aan het eind van de brief aan de Galaten neemt Paulus de pen zelf over. Wat zegt hij daar zelf over?",
        antwoorden: ["Dat hij met grote letters schrijft", "Dat zijn handschrift het mooiste is", "Dat hij het in het Hebreeuws schrijft", "Dat hij het in het donker moet doen"],
        correct: "Dat hij met grote letters schrijft",
        bijbelplaats: "Galaten 6:11",
        reveal: "\"Kijk eens met wat grote letters ik u eigenhandig schrijf.\" Paulus dicteerde zijn brieven, maar het slot schreef hij vaak zelf, als een handtekening. Bij de Galaten valt dat extra op, want zijn eigen letters waren blijkbaar veel groter dan die van de geoefende schrijver. Waarom, staat er niet bij. Sommigen denken aan zijn ogen, anderen aan nadruk: zoals wij iets in hoofdletters zetten."
    },
    {
        vraag: "In een bibliotheek in Manchester ligt een piepklein stukje papyrus, ongeveer zo groot als een bankpasje. Het is een van de oudste stukjes van het Nieuwe Testament die we hebben. Uit welk bijbelboek komt het?",
        antwoorden: ["Johannes", "Matteüs", "Handelingen", "Romeinen"],
        correct: "Johannes",
        bijbelplaats: "Johannes 18:31-33, 37-38 · papyrusfragment P52, John Rylands Library, Manchester",
        reveal: "Op het snippertje staan een paar regels uit het verhoor van Jezus door Pilatus, aan beide kanten beschreven. Het wordt meestal in de tweede eeuw gedateerd; sommige onderzoekers denken dat het ook uit het begin van de derde eeuw kan zijn. Het komt uit Egypte, ver van Efeze, waar Johannes volgens de overlevering schreef. Dat laat zien dat zijn evangelie al vroeg werd overgeschreven en ver weg werd gelezen."
    },
    {
        vraag: "Als je een bijbeltekst opzoekt, gebruik je een hoofdstuk en een vers. Sinds wanneer staan die nummers erin?",
        antwoorden: ["Pas honderden jaren na de apostelen", "De schrijvers zetten ze er zelf in", "Vanaf de eerste vertaling in het Latijn", "Sinds de boekdrukkunst in China"],
        correct: "Pas honderden jaren na de apostelen",
        bijbelplaats: "algemeen",
        reveal: "De eerste christenen schreven doorlopende tekst, zonder nummers en meestal zonder spaties tussen de woorden: INDENBEGINNEWASHETWOORD. Voor ons is dat puzzelen, maar wie gewend was zo te lezen, zag de woorden vanzelf. Vaak werd er ook hardop gelezen, en dan hoor je waar een woord ophoudt. De hoofdstukken zoals wij ze kennen komen van Stephen Langton, rond het jaar 1200. De versnummers in het Nieuwe Testament kwamen er pas in 1551 bij, van de Franse drukker Robert Estienne. Handig om iets terug te vinden, maar bedenk wel: een vers is geen zin die los bedoeld was."
    },
    {
        vraag: "In de tijd van de eerste christenen schreef vrijwel iedereen op boekrollen. Wat deden de christenen anders?",
        antwoorden: ["Zij schreven hun teksten in een boek met bladzijden", "Zij schreven alles op kleitabletten", "Zij schreven alleen op de muren van huizen", "Zij leerden alles uit hun hoofd en schreven niets op"],
        correct: "Zij schreven hun teksten in een boek met bladzijden",
        bijbelplaats: "algemeen",
        reveal: "Een boekrol lees je uitrollend, met twee handen. De christenen kozen al vroeg voor de codex: losse vellen op elkaar, aan één kant vastgemaakt, precies zoals een boek van nu. Het scheelde ruimte en je kon er sneller iets in terugzoeken. Van de oudste christelijke handschriften is bijna alles een codex, terwijl de boeken van andere schrijvers uit diezelfde tijd bijna allemaal rollen zijn."
    },
    {
        vraag: "Op oude christelijke graven en muren staat vaak een vis getekend. Waarom juist een vis?",
        antwoorden: ["De Griekse letters van \"vis\" zijn de beginletters van een korte geloofszin", "Omdat de apostelen allemaal visser waren", "Omdat vis het enige eten was dat mocht", "Omdat een vis het teken van de tempel was"],
        correct: "De Griekse letters van \"vis\" zijn de beginletters van een korte geloofszin",
        bijbelplaats: "oude christelijke grafschriften en muurschilderingen",
        reveal: "Het Griekse woord voor vis is ichthus. Neem je de vijf letters los, dan vormen ze de beginletters van vijf Griekse woorden: Jezus Christus, Gods Zoon, Redder. De hele belijdenis past dus in één tekeningetje van een vis. Je vindt het terug in de catacomben van Rome en op oude grafstenen, soms alleen als een simpel visje van twee gebogen lijnen."
    },
    {
        vraag: "In 1947 werden in een grot bij de Dode Zee kruiken met oeroude boekrollen gevonden. Eén rol bevat het hele boek Jesaja. Wat bleek daar bijzonder aan?",
        antwoorden: ["Hij was zo'n duizend jaar ouder dan de oudste volledige Hebreeuwse bijbels, en toch grotendeels gelijk", "Hij bevatte hoofdstukken van Jesaja die niemand ooit eerder had gelezen", "Hij was niet in het Hebreeuws geschreven, maar in het Latijn", "Hij bleek door de profeet Jesaja zelf geschreven te zijn"],
        correct: "Hij was zo'n duizend jaar ouder dan de oudste volledige Hebreeuwse bijbels, en toch grotendeels gelijk",
        bijbelplaats: "Dode Zeerollen, grote Jesajarol, Israël Museum, Jeruzalem",
        reveal: "De rol is van perkament, ruim zeven meter lang, en bevat alle 66 hoofdstukken van Jesaja. Toen geleerden hem naast de Hebreeuwse Bijbel legden die we al kenden, bleek de tekst grotendeels gelijk. De meeste verschillen gingen over spelling; soms was een woord of een zinnetje anders. Duizend jaar lang hebben schrijvers de tekst dus heel zorgvuldig overgeschreven. De rol wordt bewaard in Jeruzalem, in een museumgebouw waarvan het dak de vorm heeft van het deksel van zo'n kruik. Meestal ligt daar een kopie, want de echte rol is erg kwetsbaar.",
        catecheseId: "was-johannes-de-doper-een-essener"
    },
    {
        vraag: "Een Joodse groep uit de tijd van Jezus, meestal de Essenen genoemd, legde in een regelboek met een tekst uit Jesaja uit waarom ze in de woestijn gingen wonen. Welke persoon uit de Bijbel gebruikte diezelfde tekst voor zichzelf?",
        antwoorden: ["Johannes de Doper", "Paulus", "Petrus", "Mozes"],
        correct: "Johannes de Doper",
        bijbelplaats: "Jesaja 40:3 · Johannes 1:23 · Gemeenteregel uit Qumran",
        reveal: "De tekst luidt: bereid in de woestijn de weg van de Heer. Toen men Johannes vroeg wie hij was, antwoordde hij met precies deze woorden. Dezelfde tekst staat in het regelboek van deze groep, dat in een grot bij de Dode Zee is teruggevonden. Was Johannes een van hen? Dat weten we niet, maar er zijn opvallende overeenkomsten.",
        catecheseId: "was-johannes-de-doper-een-essener"
    }
];

// Kleine herbruikbare hulp: gehusselde kopie (Fisher-Yates), origineel blijft
// ongemoeid. Gebruikt voor de antwoordvolgorde in alle quizmodi: boek-quiz,
// oefenmodus, schatkist en Verborgen Schat.
function husselArray(bron) {
    const kopie = [...bron];
    for (let i = kopie.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [kopie[i], kopie[j]] = [kopie[j], kopie[i]];
    }
    return kopie;
}

// Start de Verborgen Schat-quiz. Zelfde startstramien als openSchatkist, maar
// met de eigen modus "verborgen" en de testvraag (antwoorden gehusseld).
function openVerborgenSchat() {
    zoomHeelBeeld();
    // Toegangspoort: alleen spelen als de pool open is. Bewust NIET op de
    // class in de DOM controleren — als dat element ontbreekt, zou zo'n
    // controle stilzwijgend doorlaten.
    if (!magVerborgenSchatSpelen() && !afstelModus) return;

    oefenModus = false;
    gekozenModus = "verborgen";
    gekozenBoek = null;
    gekozenNiveau = null;

    // Trek 10 willekeurige vragen uit de pool (bij een kleinere pool: alles),
    // elk met gehusselde antwoorden (origineel blijft intact). Bij opnieuw spelen
    // levert dit vanzelf een nieuwe willekeurige set op.
    vragen = kiesWillekeurigeVragen(verborgenSchatVragen, 10).map((v) => ({
        ...v,
        antwoorden: husselArray(v.antwoorden)
    }));

    document.getElementById("niveau-scherm").style.display = "none";
    const quizScherm = document.getElementById("quiz-scherm");
    quizScherm.style.display = "flex";

    const quizTitle = document.getElementById("quiz-title");
    if (quizTitle) quizTitle.innerHTML = "Verborgen Schat";

    verbergLevelHud();

    huidigeVraag = 0;
    score = 0;
    huidigeXP = 0;
    beantwoordeVragen.clear();

    updateXPBalk();
    laadVraag();
}

function laadVraag() {
    const vraagElement = document.getElementById("quiz-question");
    const antwoord1 = document.getElementById("antwoord-1");
    const antwoord2 = document.getElementById("antwoord-2");
    const antwoord3 = document.getElementById("antwoord-3");
    const antwoord4 = document.getElementById("antwoord-4");
    const resultaat = document.getElementById("resultaat");

    resultaat.innerHTML = "";

    const scoreBalk = document.getElementById("score-balk");
    if (scoreBalk) scoreBalk.style.display = oefenModus ? "none" : "";

    const stopKnop = document.getElementById("oefen-stop-knop");
    if (stopKnop) stopKnop.style.display = oefenModus ? "block" : "none";

    // Terug-knop voor een meetellende ronde: zichtbaar in elke gewone ronde
    // (evangelie, schatkist, Verborgen Schat), verborgen in de oefenmodus —
    // die heeft hierboven al zijn eigen, directe stopknop.
    const rondeStopKnop = document.getElementById("ronde-stop-knop");
    if (rondeStopKnop) rondeStopKnop.style.display = oefenModus ? "none" : "block";

    // Reset visuele feedback en klikbaarheid van het vorige antwoord
    [antwoord1, antwoord2, antwoord3, antwoord4].forEach((knop) => {
        knop.classList.remove("answer-correct", "answer-wrong");
        knop.style.pointerEvents = "";
    });

    vraagElement.innerHTML = vragen[huidigeVraag].vraag;

    antwoord1.innerHTML = vragen[huidigeVraag].antwoorden[0];
    antwoord2.innerHTML = vragen[huidigeVraag].antwoorden[1];
    antwoord3.innerHTML = vragen[huidigeVraag].antwoorden[2];
    antwoord4.innerHTML = vragen[huidigeVraag].antwoorden[3];

    antwoord1.onclick = () => checkAntwoord(vragen[huidigeVraag].antwoorden[0]);
    antwoord2.onclick = () => checkAntwoord(vragen[huidigeVraag].antwoorden[1]);
    antwoord3.onclick = () => checkAntwoord(vragen[huidigeVraag].antwoorden[2]);
    antwoord4.onclick = () => checkAntwoord(vragen[huidigeVraag].antwoorden[3]);

    // Oefenmodus: toon meteen de navigatie (← Terug / Volgende →), óók vóór het
    // antwoorden, zodat een kind vrij door de hele set kan bladeren en terug kan.
    if (oefenModus) toonOefenNav();
}

// De regel met de bijbelplaats onder een vraag of woordenboeklemma, overal in
// dezelfde vorm. Eén plek voor de uitzonderingen:
// - "algemeen" (of leeg): geen regel, want er is geen plaats om na te lezen;
// - "algemeen · …": alleen het deel na "algemeen · ";
// - Verborgen Schat (opties.bron): het label "Bron:" in plaats van "Lees het na
//   in:", want daar staan ook bronnen buiten de Bijbel.
// opties.klasse: extra class naast "bijbelplaats" (bijv. de terugblik).
function bijbelplaatsHtml(plaats, opties = {}) {
    let tekst = String(plaats || "").trim();
    if (tekst === "" || tekst === "algemeen") return "";
    if (tekst.startsWith("algemeen · ")) tekst = tekst.slice("algemeen · ".length);
    const label = opties.bron ? "Bron:" : "Lees het na in:";
    const klasse = opties.klasse ? "bijbelplaats " + opties.klasse : "bijbelplaats";
    return '<div class="' + klasse + '">' + label + " " + tekst + "</div>";
}

function checkAntwoord(antwoord) {
    const resultaat = document.getElementById("resultaat");
    const huidig = vragen[huidigeVraag];

    const knoppen = [
        document.getElementById("antwoord-1"),
        document.getElementById("antwoord-2"),
        document.getElementById("antwoord-3"),
        document.getElementById("antwoord-4")
    ];

    // Bevries de knoppen tijdens de feedback, anders kan een snelle dubbelklik
    // de score-logica nogmaals triggeren.
    knoppen.forEach((knop) => { knop.style.pointerEvents = "none"; });

    // Markeer altijd het juiste antwoord groen — zo ziet de speler óók bij
    // een foute keuze welk antwoord het wél was.
    const goedeKnop = knoppen.find((knop) => knop.innerHTML === huidig.correct);
    if (goedeKnop) goedeKnop.classList.add("answer-correct");

    // Alleen het EERSTE antwoord op een vraag telt mee voor de score/XP. Zo levert
    // terugbladeren en een vraag opnieuw (goed) invullen geen extra punten op —
    // belangrijk nu je in de oefenmodus vrij heen en weer kunt bladeren. Ook een
    // fout eerste antwoord vergrendelt de vraag: later alsnog goed geeft geen punt.
    const alGescoord = beantwoordeVragen.has(huidigeVraag);
    beantwoordeVragen.add(huidigeVraag);

    // Het eerste antwoord ook op de vraag zelf bewaren, voor de terugblik na de
    // ronde. `vragen` bestaat uit kopieën die bij elke ronde opnieuw gemaakt
    // worden, dus dit hoeft nergens gewist te worden en raakt vragenData niet.
    if (!alGescoord) huidig.gegevenAntwoord = antwoord;

    let melding;
    if (antwoord === huidig.correct) {
        melding = "✅ Goed gedaan!";
        resultaat.style.color = "#7CFF7C";

        if (!alGescoord) {
            score++;

            // XP is per ronde: +100 per goed antwoord, max 1000 — niet opslaan in localStorage.
            // De oude waarde vastleggen vóór de ophoging, zodat de presentatie de
            // werkelijke toename (nieuw − oud) toont i.p.v. een hard "+100".
            const oudeXP = huidigeXP;
            huidigeXP += 100;

            // Presentatie: zwevende "+N" + optellend tellertje. Verandert de
            // XP-waarde niet; toont enkel de sprong van oudeXP naar huidigeXP.
            toonXpToename(oudeXP, huidigeXP);
        }
    } else {
        melding = "❌ Dat is niet goed.";
        resultaat.style.color = "#FF7C7C";

        // Markeer de foute keuze rood naast de groen oplichtende juiste keuze.
        const fouteKnop = knoppen.find((knop) => knop.innerHTML === antwoord);
        if (fouteKnop) fouteKnop.classList.add("answer-wrong");
    }

    // Toon ná het antwoorden, onder het resultaat: eerst de bijbelplaats, dan
    // (optioneel) de uitleg. Elk deel verschijnt alleen als het veld bestaat, dus
    // bestaande vragen zonder die velden gedragen zich precies zoals voorheen.
    // Na het antwoorden tonen we alleen de bijbelplaats; de (soms lange) uitleg
    // blijft in de data, maar verschijnt NIET in de quiz — die houden we snel.
    // De uitleg is wél te lezen op de Vragen & uitleg-pagina.
    let extra = "";
    extra += bijbelplaatsHtml(huidig.bijbelplaats, { bron: gekozenModus === "verborgen" });
    resultaat.innerHTML = melding + extra;

    if (gekozenModus === "verborgen") {
        // Verborgen Schat: geen automatische doorloop. Toon een zelf-getempo'd
        // onthullingsscherm met de verborgen boodschap; het kind klikt zelf
        // "Volgende →". Alleen deze modus; de gewone quiz blijft snel.
        toonVsReveal(antwoord === huidig.correct, huidig);
    } else if (oefenModus) {
        // Oefenmodus: geen timer. De feedback + bijbelplaats blijven staan, met
        // daaronder de navigatie (← Terug / Volgende →) zodat het kind zelf zijn
        // tempo bepaalt en rustig kan terugbladeren om iets na te lezen.
        toonOefenNav();
    } else {
        volgendeTimer = setTimeout(gaNaarVolgende, 2000);
    }
}

function gaNaarVolgende() {
    // Een eventueel lopende XP-count-up direct afbreken en het eindgetal tonen,
    // zodat doorklikken tijdens de animatie nooit een half getal achterlaat.
    stopXpTeller();

    volgendeTimer = null;
    huidigeVraag++;
    if (huidigeVraag < vragen.length) {
        laadVraag();
    } else {
        eindScherm();
    }
}

// Eén vraag terug in de oefenmodus. Op de eerste vraag gebeurt er niets (de
// Terug-knop is dan uitgeschakeld). Alleen bedoeld voor de oefenmodus.
function gaNaarVorige() {
    stopXpTeller();
    volgendeTimer = null;
    if (huidigeVraag > 0) {
        huidigeVraag--;
        laadVraag();
    }
}

// Oefenmodus-navigatie: ← Terug en Volgende → naast elkaar. Terug is uitgeschakeld
// op de eerste vraag; Volgende → op de laatste vraag sluit de oefenronde af. Wordt
// zowel vóór als ná het antwoorden getoond, zodat een kind vrij door de set kan
// bladeren en rustig iets kan nalezen. Alleen oefenmodus; de gewone quiz houdt zijn
// snelle automatische doorloop.
function toonOefenNav() {
    const resultaat = document.getElementById("resultaat");
    if (!resultaat) return;

    const nav = document.createElement("div");
    nav.className = "oefen-nav";
    nav.style.display = "flex";
    nav.style.gap = "10px";
    nav.style.justifyContent = "center";
    nav.style.marginTop = "12px";

    const terug = document.createElement("button");
    terug.className = "answer-btn oefen-volgende oefen-terug";
    terug.textContent = "← Terug";
    terug.disabled = (huidigeVraag === 0);
    if (huidigeVraag === 0) terug.style.opacity = "0.4";
    terug.onclick = gaNaarVorige;

    const volgende = document.createElement("button");
    volgende.className = "answer-btn oefen-volgende";
    volgende.textContent = "Volgende →";
    volgende.onclick = gaNaarVolgende;

    nav.appendChild(terug);
    nav.appendChild(volgende);
    resultaat.appendChild(nav);
}

// --- XP-presentatie: zwevende "+N" + optellend tellertje ---------------------
// Puur cosmetisch. De score-/XP-logica (score, huidigeXP) blijft ongemoeid; deze
// functies tonen alleen de sprong die daar al is berekend. Bij prefers-reduced-
// motion wordt er niets geanimeerd — dan verschijnt meteen het eindgetal.

// Breekt een lopende count-up af en zet het XP-getal meteen op de echte waarde.
function stopXpTeller() {
    if (xpAnimFrame !== null) {
        cancelAnimationFrame(xpAnimFrame);
        xpAnimFrame = null;
    }
    const xpBoven = document.getElementById("xp");
    if (xpBoven) xpBoven.innerHTML = huidigeXP;
}

// Regisseert de toename: eerst een lopende animatie stoppen (geen overlap bij
// snel doorklikken), dan — afhankelijk van reduced-motion — animeren of snappen.
function toonXpToename(oudeXP, nieuweXP) {
    // Altijd eerst een eventueel nog lopende count-up annuleren.
    if (xpAnimFrame !== null) {
        cancelAnimationFrame(xpAnimFrame);
        xpAnimFrame = null;
    }

    const xpBoven = document.getElementById("xp");
    const toename = nieuweXP - oudeXP;

    const geenBeweging = window.matchMedia
        && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (geenBeweging || toename <= 0) {
        if (xpBoven) xpBoven.innerHTML = nieuweXP;   // gewoon het eindgetal
        return;
    }

    toonXpPlus(toename);              // zwevende "+N" bij het XP-getal
    animeerXpTeller(oudeXP, nieuweXP); // optellend tellertje
}

// Zwevende "+N": stijgt en vervaagt via een pure CSS-animatie (.xp-plus). We
// voegen het element toe aan #score-balk (niet aan #xp, want dat wordt elke
// frame herschreven) en halen het na de animatie weer weg.
function toonXpPlus(bedrag) {
    const balk = document.getElementById("score-balk");
    if (!balk) return;

    // Een eventueel nog zwevende "+N" eerst verwijderen, zodat er niets opstapelt.
    const bestaand = balk.querySelector(".xp-plus");
    if (bestaand) bestaand.remove();

    const plus = document.createElement("span");
    plus.className = "xp-plus";
    plus.textContent = "+" + bedrag;
    plus.addEventListener("animationend", () => plus.remove());
    balk.appendChild(plus);
}

// Optellend tellertje: ~600 ms pauze, dan ~600 ms optellen met een ease-out,
// aangedreven door requestAnimationFrame (geen setInterval). De rAF-timestamp
// dient als klok, zodat het niet afhangt van de framesnelheid. De pauze laat de
// speler eerst het groen wordende antwoord zien; pas daarna trekken de "+100" en
// de oplopende teller de aandacht. Totaal ~1200 ms, ruim binnen de 2000 ms tot de
// volgende vraag, zodat de bijbelplaats leesbaar blijft.
function animeerXpTeller(vanXP, naarXP) {
    // Vertraging vóór het optellen begint. Los benoemd zodat je hem makkelijk
    // kunt bijstellen zonder in de logica te zoeken.
    const XP_ANIMATIE_VERTRAGING = 600;

    const xpBoven = document.getElementById("xp");
    if (!xpBoven) return;

    const DUUR_MS = 600;
    let startTijd = null;

    function stap(nu) {
        if (startTijd === null) startTijd = nu;
        const verstreken = nu - startTijd;

        if (verstreken < XP_ANIMATIE_VERTRAGING) {
            xpBoven.innerHTML = vanXP;              // tijdens de pauze de oude waarde
            xpAnimFrame = requestAnimationFrame(stap);
            return;
        }

        const t = Math.min((verstreken - XP_ANIMATIE_VERTRAGING) / DUUR_MS, 1);
        const eased = 1 - Math.pow(1 - t, 3);       // ease-out (cubic): snel starten, zacht uitlopen
        xpBoven.innerHTML = Math.round(vanXP + (naarXP - vanXP) * eased);

        if (t < 1) {
            xpAnimFrame = requestAnimationFrame(stap);
        } else {
            xpBoven.innerHTML = naarXP;              // exact het eindgetal
            xpAnimFrame = null;
        }
    }

    xpAnimFrame = requestAnimationFrame(stap);
}

// --- Verborgen Schat: zelf-getempo'd onthullingsscherm -----------------------
// Alleen in de Verborgen-Schat-modus. Toont na een antwoord een onthullingskaart
// (goud/donkerblauw) met goed/fout, de "verborgen boodschap" (q.reveal) en een
// link naar de Catechese. Het kind klikt zelf "Volgende →".
function toonVsReveal(isGoed, q) {
    const scherm = document.getElementById("vs-reveal-scherm");
    const uitslag = document.getElementById("vs-reveal-uitslag");
    const kop = document.getElementById("vs-reveal-kop");
    const tekst = document.getElementById("vs-reveal-tekst");
    const meerKnop = document.getElementById("vs-reveal-catechese");
    const meerMelding = document.getElementById("vs-reveal-meer-melding");

    if (uitslag) {
        uitslag.textContent = isGoed ? "✅ Goed gedaan!" : "❌ Dat is niet goed.";
        uitslag.classList.toggle("goed", isGoed);
        uitslag.classList.toggle("fout", !isGoed);
    }

    // De boodschap-tekst en kop verschijnen alleen als er een reveal bij deze
    // vraag hoort. Anders: enkel goed/fout + Volgende.
    const heeftReveal = !!(q && q.reveal);
    if (kop) kop.style.display = heeftReveal ? "" : "none";
    if (tekst) {
        tekst.textContent = heeftReveal ? q.reveal : "";
        tekst.style.display = heeftReveal ? "" : "none";
    }
    // De Catechese-knop hangt aan de catecheseId, niet aan de reveal: alleen
    // tonen als er echt een artikel te openen valt. Haal je de catechese-tekst
    // bij een vraag weg (of voeg je er later een toe), dan volgt de knop
    // vanzelf — hier hoeft dan niets aangepast te worden.
    const heeftCatechese = !!(q && q.catecheseId);
    if (meerKnop) {
        meerKnop.style.display = (heeftReveal && heeftCatechese) ? "" : "none";
        // De catecheseId bewaren voor de deep-link vanuit vsRevealMeer().
        meerKnop.dataset.catecheseId = heeftCatechese ? q.catecheseId : "";
    }
    if (meerMelding) {
        meerMelding.textContent = "";
        meerMelding.classList.remove("zichtbaar");
    }

    if (scherm) scherm.style.display = "flex";
}

// "Volgende →": de kaart sluiten en zelf doorgaan naar de volgende vraag.
function vsRevealVolgende() {
    const scherm = document.getElementById("vs-reveal-scherm");
    if (scherm) scherm.style.display = "none";
    gaNaarVolgende();
}

// "Meer ontdekken → Catechese": als er later een catecheseId aan de vraag hangt,
// opent dit straks rechtstreeks het Catechese-artikel. Voorlopig (nog geen id)
// een rustige placeholder-melding op de kaart.
function vsRevealMeer() {
    const meerKnop = document.getElementById("vs-reveal-catechese");
    const id = meerKnop ? meerKnop.dataset.catecheseId : "";
    if (id && typeof openOntdekOnderwerp === "function" && vindOntdekOnderwerp(id)) {
        // De onthullingskaart is het scherm waar we vandaan komen. Door hem als
        // huidig scherm te zetten duwt gaNaarScherm() hem op de stack, verbergt
        // hem, en keert gaTerug() vanuit het artikel er netjes naar terug. De
        // lopende Verborgen Schat-ronde blijft daaronder onaangeroerd staan; de
        // stack wordt hier bewust NIET geleegd, want de ronde gaat door.
        huidigScherm = "vs-reveal-scherm";
        openOntdekOnderwerp(id);
        return;
    }
    const meerMelding = document.getElementById("vs-reveal-meer-melding");
    if (meerMelding) {
        meerMelding.textContent = "Binnenkort kun je hier meer over lezen in Ontdekken.";
        meerMelding.classList.add("zichtbaar");
    }
}

function terugNaarStartscherm() {
    document.getElementById("quiz-scherm").style.display = "none";
    document.getElementById("niveau-scherm").style.display = "none";

    // Centrale opruiming van de rondestatus: een eventueel lopende feedback-timer
    // stoppen en de ronde-Terug-knop + het stop-bevestigingsvenster verbergen. Zo
    // loopt een afgebroken ronde niet alsnog door en begint een volgende ronde
    // gegarandeerd schoon. Geldt voor álle rondes, want elke ronde eindigt hier.
    clearTimeout(volgendeTimer);
    volgendeTimer = null;
    rondeStopPendingAdvance = false;
    const rondeStopKnop = document.getElementById("ronde-stop-knop");
    if (rondeStopKnop) rondeStopKnop.style.display = "none";
    const rondeStopScherm = document.getElementById("ronde-stop-scherm");
    if (rondeStopScherm) rondeStopScherm.style.display = "none";

    // eindScherm() heeft de quiz-box leeggeschreven met een eindbericht; zet de
    // originele structuur (titel, score-balk, vraag, antwoordknoppen, resultaat)
    // weer terug zodat een volgende quiz gewoon werkt zonder pagina-reload.
    const quizBox = document.querySelector("#quiz-scherm .quiz-box");
    if (quizBox) {
        quizBox.innerHTML = `
            <h2 id="quiz-title" class="quiz-title">Matteüs Quiz</h2>
            <div id="score-balk">
                XP: <span id="xp">0</span>
            </div>
            <p id="quiz-question" class="quiz-question"></p>
            <button id="antwoord-1" class="answer-btn"></button>
            <button id="antwoord-2" class="answer-btn"></button>
            <button id="antwoord-3" class="answer-btn"></button>
            <button id="antwoord-4" class="answer-btn"></button>
            <div id="resultaat"></div>
        `;
    }

    // Reset de tijdelijke quiz-state. De schildpunten in localStorage blijven
    // staan; alleen de momentscore (huidigeXP) wordt naar 0 gezet.
    huidigeVraag = 0;
    score = 0;
    huidigeXP = 0;
    beantwoordeVragen.clear();
    gekozenBoek = null;
    gekozenNiveau = null;
    gekozenModus = "boek";
    oefenModus = false;
    vragen = [];

    // Wie hier komt, verlaat de Bijbeltraining-tak hoe dan ook: pad vergeten,
    // zodat een volgend bezoek aan het kruispunt schoon begint.
    leegSchermStack();

    // FIX 5: HUD weer zichtbaar maken bij terugkeer naar het startscherm
    toonLevelHud();

    updateXPBalk();

    // Verborgen schat verversen: net een kist verdiend in deze ronde kan de
    // diamanten kist onthullen zodra alle drie behaald zijn.
    werkVerborgenSchatBij();

    // Lantaarn van het Bijbelkidsalbum: een net verdiende ster laat hem oplichten.
    werkAlbumLantaarnBij();

    // De NT-prijzenkast live verversen, zodat een zojuist verdiende trofee
    // meteen zichtbaar is en niet pas na opnieuw scherm 2 binnenkomen.
    if (typeof nt2Kast !== "undefined") bouwNtKast(nt2Kast);
}

// --- Ronde stoppen (met bevestiging) ----------------------------------------
// Tijdens elke meetellende ronde (evangelie, schatkist, Verborgen Schat) kan de
// speler met de Terug-knop linksboven stoppen. Eerst een korte bevestiging; pas
// bij "Stoppen" gaat de ronde verloren. Werkt voor álle rondes tegelijk, omdat
// het op de gedeelde quiz-machinerie aanhaakt en niet per evangelieboek bestaat.
function vraagRondeStoppen() {
    // Pauzeer een eventueel lopende "ga naar volgende"-timer, zodat de ronde niet
    // achter het bevestigingsvenster doorloopt (en bijv. ongemerkt het eindscherm
    // met beloning bereikt) terwijl de speler nog nadenkt.
    if (volgendeTimer !== null) {
        clearTimeout(volgendeTimer);
        volgendeTimer = null;
        rondeStopPendingAdvance = true;
    }
    const scherm = document.getElementById("ronde-stop-scherm");
    if (scherm) scherm.style.display = "flex";
}

function annuleerRondeStoppen() {
    // "Doorgaan": het venster sluiten en de ronde gewoon laten doorlopen. Was er
    // net geantwoord (timer gepauzeerd), dan hervatten we de onderbroken doorloop.
    const scherm = document.getElementById("ronde-stop-scherm");
    if (scherm) scherm.style.display = "none";
    if (rondeStopPendingAdvance) {
        rondeStopPendingAdvance = false;
        gaNaarVolgende();
    }
}

function bevestigRondeStoppen() {
    // "Stoppen": de ronde afbreken. terugNaarStartscherm() wist de timer, verbergt
    // de knop en reset de volledige rondestatus. Er wordt bewust géén eindScherm()
    // aangeroepen, dus geen XP/trofee/schatkist/Verborgen-Schat-unlock opgeslagen.
    rondeStopPendingAdvance = false;
    const scherm = document.getElementById("ronde-stop-scherm");
    if (scherm) scherm.style.display = "none";
    terugNaarStartscherm();
}

// --- Navigatiestack (Bijbeltraining-tak) ------------------------------------
// Eén mechaniek voor alle Terug-knoppen binnen Bijbeltraining, in plaats van
// dertien losse sluit-/terug-functies. gaNaarScherm() verbergt het scherm dat
// nu openstaat, zet het op de stack en toont het nieuwe; gaTerug() draait dat
// om. Is de stack leeg, dan gaat het laatste scherm dicht en zie je vanzelf het
// startscherm weer — dat is geen overlay maar ligt eronder.
//
// De quiz-tak (#niveau-scherm, #quiz-scherm) doet hier NIET aan mee: die houdt
// terugNaarStartscherm(). Zodra de Bijbeltraining-tak wordt verlaten, wordt de
// stack geleegd, zodat een volgend bezoek schoon begint.
const schermStack = [];

// Het scherm dat nu openstaat, of null als er geen overlay uit deze tak open is.
let huidigScherm = null;

// Toont een scherm en onthoudt waar we vandaan kwamen.
function gaNaarScherm(id) {
    zoomHeelBeeld();
    if (huidigScherm) {
        const oud = document.getElementById(huidigScherm);
        if (oud) oud.style.display = "none";
        schermStack.push(huidigScherm);
    }
    const nieuw = document.getElementById(id);
    if (nieuw) nieuw.style.display = "flex";
    huidigScherm = id;
}

// Eén scherm terug. Lege stack = terug naar het startscherm.
function gaTerug() {
    if (huidigScherm) {
        const oud = document.getElementById(huidigScherm);
        if (oud) oud.style.display = "none";
    }
    const vorige = schermStack.pop();
    if (vorige) {
        const nieuw = document.getElementById(vorige);
        if (nieuw) nieuw.style.display = "flex";
        huidigScherm = vorige;
    } else {
        // Stack leeg: de tak is verlaten, dus meteen alles opruimen.
        leegSchermStack();
    }
}

// De tak wordt verlaten: pad vergeten. Ook de boek- en niveaukeuze van Oefenen
// & nalezen hoort bij dat pad — wie de tak verlaat, begint een volgende keer
// weer bij het boek.
function leegSchermStack() {
    schermStack.length = 0;
    huidigScherm = null;
    onBoek = null;
    onNiveau = null;
}

// --- Bijbeltraining ---------------------------------------------------------
// Opent het Bijbeltraining-kruispunt: het begin van de tak, dus met een schone
// stack. De Terug-knop hier loopt via gaTerug() en komt op een lege stack uit,
// waarmee het kruispunt sluit en het startscherm weer zichtbaar wordt.
function openBijbeltraining() {
    leegSchermStack();
    gaNaarScherm("bijbeltraining-scherm");
}

// --- Oefenen & nalezen ------------------------------------------------------
// Eén route voor allebei de manieren van werken:
//
//   Bijbeltraining -> boek -> niveau -> "Wat wil je doen?" -> Oefenen of Nalezen
//
// Tot en met het modusscherm loopt alles op de navigatiestack, dus elke Terug is
// gewoon gaTerug(). Pas ná de moduskeuze splitsen de twee: Nalezen blijft op de
// stack, Oefenen draagt over aan de quiz-tak en leegt de stack.
//
// Eigen statusvariabelen, losstaand van de quiz (gekozenBoek/gekozenNiveau).
// leegSchermStack() zet ze weer op null zodra de tak wordt verlaten.
let onBoek = null;
let onNiveau = null;

// Klasse van een boekknop. Stond vroeger op de vier statische knoppen in
// index.html, waar hij als sjabloon werd gekopieerd; nu die knoppen weg zijn
// staat hij hier.
const ON_BOEK_KNOP_CLASS = "answer-btn niveau-btn niveau-beginner menu-knop-blauw";

// Bijbeltraining -> boekkeuze
function openOefenenNalezen() {
    vulOnBoeken();
    gaNaarScherm("on-boek-scherm");
}

// Vult het boekscherm met alle 18 boeken uit boekNaarKey. De knoppen komen vóór
// de onderste Terug-knop, zodat die onderaan blijft staan. Bouwt maar één keer
// op (dataset-vlag) en maakt de box scrollbaar, want 18 boeken passen niet op
// één scherm.
function vulOnBoeken() {
    const terugKnop = document.getElementById("on-boek-terug-onder");
    if (!terugKnop) return;                                 // onbekende opmaak

    const ouder = terugKnop.parentElement;
    if (!ouder || ouder.dataset.onVol === "1") return;      // al gevuld

    Object.keys(boekNaarKey).forEach((boek) => {
        const knop = document.createElement("button");
        knop.type = "button";
        knop.className = ON_BOEK_KNOP_CLASS;
        knop.textContent = boek;
        knop.onclick = () => kiesOnBoek(boek);
        ouder.insertBefore(knop, terugKnop);
    });

    // Lijst scrollbaar maken zodat alle boeken op één scherm passen.
    ouder.style.maxHeight = "72vh";
    ouder.style.overflowY = "auto";

    ouder.dataset.onVol = "1";
}

// Boek gekozen -> niveaukeuze (titel toont het boek)
function kiesOnBoek(boek) {
    onBoek = boek;
    const titel = document.getElementById("on-niveau-titel");
    if (titel) titel.textContent = boek;
    gaNaarScherm("on-niveau-scherm");
}

// Niveau gekozen -> "Wat wil je doen?" (titel toont boek + niveau)
function kiesOnNiveau(niveau) {
    onNiveau = niveau;
    const titel = document.getElementById("modus-titel");
    if (titel) titel.textContent = boekNiveauTitel(onBoek, niveau);
    gaNaarScherm("modus-scherm");
}

// "Oefenen": hier verlaat de speler de Bijbeltraining-tak. De quiz-tak neemt het
// over met zijn eigen Terug (terugNaarStartscherm), dus de stack heeft daar
// niets meer te zoeken. Boek en niveau staan al vast, daarom gaat openBoek()
// meteen door naar kiesNiveau(): #niveau-scherm komt er niet aan te pas.
// Boek en niveau eerst in lokale variabelen, want leegSchermStack() wist ze.
function kiesOefenen() {
    const boek = onBoek;
    const niveau = onNiveau;
    if (!boek || !niveau) return;

    document.getElementById("modus-scherm").style.display = "none";
    leegSchermStack();

    openBoek(boek, { vergrendel: false, oefen: true });
    kiesNiveau(niveau);
}

// "Nalezen": blijft op de stack, zodat Terug stap voor stap terugloopt.
function kiesNalezen() {
    if (!onBoek || !onNiveau) return;
    bouwVuLijst();
    gaNaarScherm("vu-lijst-scherm");
}
// =========================
// ONTDEKKEN — config-gestuurde hub
// Vervangt de losse schermen van Naslag & uitleg en Catechese. Eén rubriekenlijst
// stuurt drie generieke schermen aan: de hub, de onderwerpenlijst en het detail.
// De teksten staan in ontdekken-inhoud.js; hier staat alleen de structuur.
//
// Eén rubriek:
//   id           sleutel; ook het aanknopingspunt voor deep-links
//   naam         de knoptekst
//   knopClass    optioneel; extra stijlklasse (bestaande CSS)
//   inleiding    optioneel; kadertje boven de onderwerpenlijst
//   onderwerpen  lijst; bij precies één onderwerp slaat de hub de lijst over
//   extern       optioneel; verlaat het spel naar een HTML-pagina
//   slot         optioneel; functie die true geeft zodra de rubriek open is
//   slotHint     regel onder een rubriek die nog op slot zit
//
// Eén onderwerp is óf inhoud (type "lexicon" / "artikel" + inhoud), óf een
// kaart (type "kaart" + kaart: een kaartconfig uit ontdekken-inhoud.js), óf een
// verwijzing (verwijstNaar: id van een onderwerp elders). Zo staat dezelfde
// tekst nooit twee keer.
// =========================

// "Waar gebeurde het" blijft op slot tot de kaart is goedgekeurd. Dit is de
// enige vlag: op true zetten opent de rubriek voor iedereen. Met ?afstel=aan
// staat hij ook nu al open, om de namen op de kaart te kunnen afstellen.
const WAAR_GEBEURDE_HET_OPEN = true;

// De kaart "Wie regeerde waar?" staat achter een eigen vlag, tot hij is
// goedgekeurd. Op true zetten = zichtbaar voor iedereen. Met ?heersers=aan in
// de adresbalk is hij nu al te bekijken (alleen op dat moment, niets bewaard).
const HEERSERS_KAART_OPEN = true;
const heersersKaartZichtbaar = HEERSERS_KAART_OPEN ||
    new URLSearchParams(window.location.search).get("heersers") === "aan";

const ontdekRubrieken = [
    { id: "woorden", naam: "Woordenboek",
      onderwerpen: [
          { id: "woordenboek", naam: "Woordenboek", type: "lexicon", inhoud: ONTDEK_WOORDENBOEK }
      ] },

    { id: "wie", naam: "Wie is wie",
      onderwerpen: [
          { id: "wie-bestuur", naam: "Bestuur en rechtspraak", type: "lexicon", inhoud: ONTDEK_WIE_BESTUUR },
          { id: "wie-herodes", naam: "De familie Herodes", type: "artikel", inhoud: ONTDEK_WIE_HERODES },
          { id: "wie-leger", naam: "Leger en bewaking", type: "lexicon", inhoud: ONTDEK_WIE_LEGER },
          { id: "wie-tempel", naam: "Tempel en synagoge", type: "lexicon", inhoud: ONTDEK_WIE_TEMPEL },
          { id: "wie-groepen", naam: "Groepen en stromingen", type: "lexicon", inhoud: ONTDEK_WIE_GROEPEN },
          { id: "wie-gemeenten", naam: "Taken in de eerste gemeenten", type: "lexicon", inhoud: ONTDEK_WIE_GEMEENTEN },
          { id: "wie-beroepen", naam: "Beroepen en werk", type: "lexicon", inhoud: ONTDEK_WIE_BEROEPEN },
          { id: "wie-huishouden", naam: "Huishouden en dienst", type: "lexicon", inhoud: ONTDEK_WIE_HUISHOUDEN }
      ] },
    // Op slot tot WAAR_GEBEURDE_HET_OPEN (hierboven) op true staat. De ids
    // worden ook gebruikt door naarKaart en tekstVan in de kaartgegevens.
    { id: "waar", naam: "Waar gebeurde het",
      slot: () => WAAR_GEBEURDE_HET_OPEN || afstelModus,
      slotHint: "Binnenkort",
      onderwerpen: [
          { id: "kaart-land", naam: "Het land in de tijd van Jezus", type: "kaart", kaart: ONTDEK_KAART_LAND },
          { id: "kaart-galilea", naam: "Galilea en het noorden", type: "kaart", kaart: ONTDEK_KAART_GALILEA },
          ...(heersersKaartZichtbaar
              // Streeknamen en legenda staan los van de aangeleverde config
              // (die wordt in zijn geheel vervangen) en komen er hier bij.
              ? [{ id: "kaart-heersers", naam: "Wie regeerde waar?", type: "kaart",
                   kaart: Object.assign(ONTDEK_KAART_HEERSERS, ONTDEK_KAART_HEERSERS_LAGEN) }]
              : [])
      ] },

    { id: "hoe", naam: "Hoe leefden ze toen",
      inleiding: ONTDEK_HOE_INLEIDING,
      onderwerpen: [
          { id: "geld",  naam: "Geld",  type: "artikel", inhoud: ONTDEK_GELD  },
          { id: "maten", naam: "Maten", type: "artikel", inhoud: ONTDEK_MATEN },
          { id: "tijd",  naam: "Tijd",  type: "artikel", inhoud: ONTDEK_TIJD  }
      ] },

    { id: "patronen", naam: "Verborgen patronen", onderwerpen: ONTDEK_PATRONEN },

    { id: "kerken", naam: "De verschillende kerken",
      knopClass: "catechese-knop", extern: "kerken.html" },

    { id: "schat", naam: "Verborgen Schat",
      knopClass: "naslag-diamant",
      slot: isVerborgenSchatOntgrendeld,
      slotHint: "Speel eerst de Verborgen Schat om te ontgrendelen",
      onderwerpen: ONTDEK_SCHAT }
];

// De rubriek waar de speler nu in zit; nodig voor de lijst en de titel.
let ontdekRubriek = null;

// Zonder slot staat een rubriek altijd open.
function rubriekIsOpen(rubriek) {
    return typeof rubriek.slot !== "function" || rubriek.slot();
}

// Bijbeltraining -> de hub
function openOntdekken() {
    bouwOntdekRubrieken();
    gaNaarScherm("ontdek-scherm");
}

// De rubriekknoppen uit de config. Een rubriek op slot krijgt dezelfde vorm als
// elk ander vergrendeld onderdeel in het spel: .vergrendeld (gedimd, slotje via
// ::after) met een .naslag-slot-hint eronder. Geen nieuwe CSS.
function bouwOntdekRubrieken() {
    const houder = document.getElementById("ontdek-rubrieken");
    if (!houder) return;
    houder.innerHTML = "";

    ontdekRubrieken.forEach((rubriek) => {
        const open = rubriekIsOpen(rubriek);
        const knop = document.createElement("button");
        knop.type = "button";
        knop.className = "answer-btn niveau-btn "
            + (rubriek.knopClass || "niveau-beginner menu-knop-blauw")
            + (open ? "" : " vergrendeld");
        knop.textContent = rubriek.naam;
        knop.setAttribute("aria-disabled", open ? "false" : "true");
        knop.onclick = () => kiesOntdekRubriek(rubriek.id);
        houder.appendChild(knop);

        if (!open && rubriek.slotHint) {
            const hint = document.createElement("p");
            hint.className = "naslag-slot-hint";
            hint.textContent = rubriek.slotHint;
            houder.appendChild(hint);
        }
    });
}

// Rubriek gekozen. Een rubriek op slot doet bewust niets; een externe rubriek
// verlaat het spel; een rubriek met precies één onderwerp slaat de lijst over.
function kiesOntdekRubriek(id) {
    const rubriek = ontdekRubrieken.find((r) => r.id === id);
    if (!rubriek || !rubriekIsOpen(rubriek)) return;

    if (rubriek.extern) {
        window.location.href = rubriek.extern;
        return;
    }

    ontdekRubriek = rubriek;
    const onderwerpen = rubriek.onderwerpen || [];

    if (onderwerpen.length === 1) {
        openOntdekOnderwerp(onderwerpen[0].id);
        return;
    }

    bouwOntdekLijst();
    gaNaarScherm("ontdek-lijst-scherm");
}

// De onderwerpen van de huidige rubriek. Een lege rubriek zegt dat eerlijk.
function bouwOntdekLijst() {
    const rubriek = ontdekRubriek;
    if (!rubriek) return;

    const titel = document.getElementById("ontdek-lijst-titel");
    if (titel) titel.textContent = rubriek.naam;

    const inleiding = document.getElementById("ontdek-lijst-inleiding");
    if (inleiding) {
        inleiding.textContent = rubriek.inleiding || "";
        inleiding.style.display = rubriek.inleiding ? "" : "none";
    }

    const houder = document.getElementById("ontdek-lijst");
    if (!houder) return;
    houder.innerHTML = "";

    const onderwerpen = rubriek.onderwerpen || [];
    if (onderwerpen.length === 0) {
        houder.innerHTML = `<div class="vu-geen-uitleg">Hier komen binnenkort onderwerpen.</div>`;
        return;
    }

    onderwerpen.forEach((onderwerp) => {
        const rij = document.createElement("button");
        rij.type = "button";
        rij.className = "vu-item";
        rij.onclick = () => openOntdekOnderwerp(onderwerp.id);
        rij.innerHTML = `<span class="vu-vraag">${onderwerp.naam}</span>`;
        houder.appendChild(rij);
    });
}

// Zoekt een onderwerp op id, dwars door alle rubrieken. Zo blijft een deep-link
// werken, ook als een onderwerp later naar een andere rubriek verhuist.
function vindOntdekOnderwerp(id) {
    for (const rubriek of ontdekRubrieken) {
        const gevonden = (rubriek.onderwerpen || []).find((o) => o.id === id);
        if (gevonden) return gevonden;
    }
    return null;
}

// Opent één onderwerp. Een verwijzing wordt eerst gevolgd, zodat dezelfde tekst
// maar op één plek hoeft te staan. Waar Terug naartoe gaat regelt de
// navigatiestack: dat is het scherm dat openstond toen dit werd geopend — de
// onderwerpenlijst, of de Verborgen-Schat-onthullingskaart.
function openOntdekOnderwerp(id) {
    let onderwerp = vindOntdekOnderwerp(id);
    if (onderwerp && onderwerp.verwijstNaar) {
        onderwerp = vindOntdekOnderwerp(onderwerp.verwijstNaar);
    }
    if (!onderwerp) return;

    // Een kaart heeft een eigen, breder scherm. Vanuit de lijst begint de
    // reeks kaarten opnieuw (zie volgKaartLink).
    if (onderwerp.type === "kaart") {
        kaartTerugStapel.length = 0;
        openOntdekKaart(onderwerp.kaart);
        return;
    }

    const titel = document.getElementById("ontdek-detail-titel");
    if (titel) titel.textContent = onderwerp.naam;

    const houder = document.getElementById("ontdek-detail");
    if (houder) houder.innerHTML = rendeerOntdekInhoud(onderwerp);

    gaNaarScherm("ontdek-detail-scherm");

    // Bovenaan beginnen, anders blijft de scrollpositie van een vorig onderwerp staan.
    const box = document.querySelector("#ontdek-detail-scherm .quiz-box");
    if (box) box.scrollTop = 0;
}

// Zet een onderwerp om in HTML. Elk blok valt op een bestaande CSS-klasse, dus
// een nieuw onderwerp vraagt nooit om nieuwe opmaak.
function rendeerOntdekInhoud(onderwerp) {
    const inhoud = onderwerp.inhoud || [];

    if (onderwerp.type === "lexicon") {
        return inhoud.map((e) => {
            // Een verwijzing toont de regel met dezelfde term uit een ander
            // lexicon, zodat de tekst maar op één plek staat.
            if (e.verwijstNaar) {
                const doel = vindOntdekOnderwerp(e.verwijstNaar);
                const regel = doel && (doel.inhoud || []).find((d) => d.term === e.term && !d.verwijstNaar);
                if (!regel) {
                    console.warn(`Ontdekken: verwijzing "${e.term}" naar "${e.verwijstNaar}" niet gevonden.`);
                    return "";
                }
                e = regel;
            }
            // Tekst en bijbelplaats samen in één blok, zodat zichtbaar is welke
            // bijbelplaats bij welk lemma hoort.
            // Een witregel (\n\n) in de uitleg begint een nieuwe alinea, zoals
            // bij de uitleg van quizvragen; de term staat voor de eerste.
            let r = String(e.uitleg).split(/\n\s*\n/).filter((a) => a.trim() !== "")
                .map((a, i) => i === 0
                    ? `<p class="naslag-item"><span class="naslag-term">${e.term}</span> — ${a}</p>`
                    : `<p class="naslag-item">${a}</p>`)
                .join("");
            r += bijbelplaatsHtml(e.bijbelplaats);
            return `<div class="naslag-lemma">${r}</div>`;
        }).join("");
    }

    return inhoud.map((blok) => {
        if (blok.kop)   return `<h3 class="naslag-kop">${blok.kop}</h3>`;
        if (blok.kader) return `<div class="naslag-kadertje">${blok.kader}</div>`;
        if (blok.noot)  return `<p class="naslag-noot">${blok.noot}</p>`;
        if (blok.item)  return `<p class="naslag-item">${blok.item}</p>`;
        if (blok.tabel) {
            const t = blok.tabel;
            const koprij = (t.koppen || []).length
                ? `<tr>${t.koppen.map((k) => `<th>${k}</th>`).join("")}</tr>`
                : "";
            const rijen = (t.rijen || [])
                .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("");
            return `<table class="naslag-tabel">${koprij}${rijen}</table>`;
        }
        return "";
    }).join("");
}

// --- Ontdekken: kaarten (Waar gebeurde het) ---------------------------------
// Een kaart is een afbeelding met namen erop. Alles komt uit de kaartconfig in
// ontdekken-inhoud.js (afbeelding, titel, plaatsen met naam/soort/x/y/tekst);
// hier staat alleen hoe hij getoond wordt. De opmaak per soort (streek, stad,
// water, berg) staat in style.css onder "KAARTEN".
//
// Posities zijn procenten van de kaart. In afstelmodus (?afstel=aan) zijn de
// namen te verslepen; de nieuwe posities gaan naar localStorage en overrulen
// de config (op dit apparaat), en "Exporteer posities" geeft ze terug om in
// ontdekken-inhoud.js te zetten. Zelfde aanpak als de Schatkamer.
const KAART_AFSTEL_OPSLAG = "afstel_kaartposities_v1";

// De kaart die nu openstaat; nodig voor de afstel-export.
let actieveKaart = null;

// Kaarten die via een link (naarKaart) zijn verlaten, met hun zoomstand.
// Terug op het kaartscherm haalt eerst de bovenste hiervan terug; pas als de
// stapel leeg is, gaat Terug naar het vorige scherm (gaTerug).
const kaartTerugStapel = [];

// De kaart van een onderwerp in "Waar gebeurde het", op id.
function vindKaart(id) {
    const o = vindOntdekOnderwerp(id);
    return o && o.type === "kaart" ? o.kaart : null;
}

// Een plaats met tekstVan krijgt tekst, bijbelplaats en woordenboek van de
// plaats met dezelfde naam op die andere kaart. Eigen velden gaan voor.
function kaartPlaatsInfo(plaats) {
    if (!plaats.tekstVan) return plaats;
    const bronKaart = vindKaart(plaats.tekstVan);
    const bron = bronKaart && bronKaart.plaatsen.find((p) => p.naam === plaats.naam);
    if (!bron) {
        console.warn(`Kaart: tekstVan "${plaats.tekstVan}" heeft geen plaats "${kaartNaamPlat(plaats.naam)}".`);
        return plaats;
    }
    const info = Object.assign({}, plaats);
    ["tekst", "bijbelplaats", "woordenboek"].forEach((veld) => {
        if (!info[veld] && bron[veld]) info[veld] = bron[veld];
    });
    return info;
}

// Link in het venstertje naar een andere kaart: de huidige kaart (met zijn
// zoomstand) gaat op de stapel, het scherm blijft hetzelfde.
function volgKaartLink(id) {
    const kaart = vindKaart(id);
    if (!kaart) return;
    kaartTerugStapel.push({ kaart: actieveKaart, zoom: Object.assign({}, kaartZoom) });
    openOntdekKaart(kaart, { zelfdeScherm: true });
}

// Terug-knop van het kaartscherm.
function kaartTerug() {
    const vorige = kaartTerugStapel.pop();
    if (vorige) openOntdekKaart(vorige.kaart, { zelfdeScherm: true, zoom: vorige.zoom });
    else gaTerug();
}

function leesKaartAfstel() {
    try { return JSON.parse(localStorage.getItem(KAART_AFSTEL_OPSLAG)) || {}; }
    catch (e) { return {}; }
}
function schrijfKaartAfstel(map) {
    try { localStorage.setItem(KAART_AFSTEL_OPSLAG, JSON.stringify(map)); } catch (e) { /* geen opslag */ }
}
// Afstel-sleutel per plaats: afbeelding + naam, zodat twee kaarten met
// dezelfde plaatsnaam elkaar niet raken. Zonder ?v=, zodat afgestelde posities
// blijven staan als het versienummer van de kaart omhooggaat.
function kaartAfstelSleutel(kaart, plaats) {
    return kaart.afbeelding.split("?")[0] + "|" + plaats.naam;
}

// Een naam met "\n" (regelafbreking op de kaart) als één regel, met een spatie.
// Alleen voor het venstertje en het afstelpaneel; de export houdt de "\n",
// zodat terugplakken en bewaarde afstelposities blijven werken.
function kaartNaamPlat(naam) {
    return String(naam).replace(/\s*\n\s*/g, " ");
}

// Waar de naam staat ten opzichte van het merkje (stad, berg, water met merk).
const KAART_KANTEN = ["rechts", "links", "boven", "onder"];
function kaartKant(plaats) {
    return KAART_KANTEN.includes(plaats.kant) ? plaats.kant : "rechts";
}
function heeftKaartMerk(plaats) {
    return plaats.soort === "stad" || plaats.soort === "berg" ||
        (plaats.soort === "water" && plaats.merk === true);
}

// opties.zelfdeScherm: het kaartscherm staat al open (link naar een andere
// kaart of terug daarvan), dus geen nieuwe stap in de navigatiestack.
// opties.zoom: de zoomstand om mee te beginnen (standaard de hele kaart).
function openOntdekKaart(kaart, opties) {
    if (!kaart) return;
    opties = opties || {};
    actieveKaart = kaart;
    actieveKaartTijd = 0;               // kaart met tijden: de eerste is actief

    // Het vlak krijgt de verhouding van deze kaart.
    const vlak = document.querySelector("#ontdek-kaart-scherm .kaart-vlak");
    if (vlak) {
        vlak.style.setProperty("--kaart-b", kaart.breedte);
        vlak.style.setProperty("--kaart-h", kaart.hoogte);
        // Titelblok op telefoonformaat linksboven of rechtsboven (CSS).
        vlak.classList.toggle("kop-links", kaart.kopTelefoon === "links");
    }

    const titel = document.getElementById("ontdek-kaart-titel");
    if (titel) titel.textContent = kaart.titel;

    // Optionele regels onder de titel en onder de kaart; leeg = weg.
    [["ontdek-kaart-uitleg", kaart.uitleg], ["ontdek-kaart-voetnoot", kaart.voetnoot]].forEach(([id, tekst]) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.textContent = tekst || "";
        el.style.display = tekst ? "" : "none";
    });

    bouwKaart(document.getElementById("ontdek-kaart"), kaart);
    bouwKaartTijden(kaart);
    // Knop naar een artikel (artikelLink); zonder dat veld weg.
    const artikelEl = document.getElementById("kaart-artikel");
    if (artikelEl) {
        artikelEl.textContent = kaart.artikelLink ? kaart.artikelLink.tekst : "";
        artikelEl.style.display = kaart.artikelLink ? "" : "none";
    }
    sluitKaartVenster();
    if (!opties.zelfdeScherm) gaNaarScherm("ontdek-kaart-scherm");
    const z = opties.zoom;
    if (z) zetKaartZoom(z.z, z.x, z.y);
    else zetKaartZoom(1, 0, 0);
    const zoomKnoppen = document.getElementById("kaart-zoom");
    if (zoomKnoppen) zoomKnoppen.style.display = afstelModus ? "none" : "";
    if (afstelModus) initKaartAfstel();
}

function bouwKaart(houder, kaart) {
    if (!houder) return;
    houder.innerHTML = "";
    houder.classList.toggle("afstel", afstelModus);
    houder.style.aspectRatio = kaart.breedte + " / " + kaart.hoogte;

    // Afbeelding en namen samen in één laag; die laag krijgt de zoom
    // (transform, zie .kaart-laag), zodat de namen meegroeien met de kaart.
    const laag = document.createElement("div");
    laag.className = "kaart-laag";
    houder.appendChild(laag);

    const img = document.createElement("img");
    img.className = "ontdek-kaart-beeld";
    img.src = kaart.afbeelding;
    img.alt = kaart.titel;
    img.draggable = false;
    laag.appendChild(img);

    // Een kaart met tijden ("Wie regeerde waar?") heeft gebieden in plaats
    // van plaatsen; die tekent toonKaartTijd, in dezelfde laag.
    if (kaart.tijden) {
        const gebieden = document.createElement("div");
        gebieden.className = "kaart-gebieden";
        laag.appendChild(gebieden);
        toonKaartTijd(kaart, 0);
    }
    const legendaEl = document.getElementById("kaart-legenda");
    if (legendaEl && !kaart.legenda) legendaEl.style.display = "none";

    const afstel = leesKaartAfstel();
    (kaart.plaatsen || []).forEach((plaats) => {
        // Een afgestelde positie (en kant) gaat voor de config.
        const pos = Object.assign({}, plaats, afstel[kaartAfstelSleutel(kaart, plaats)] || {});
        const info = kaartPlaatsInfo(plaats);
        const heeftTekst = !!(info.tekst && info.tekst.trim());

        // Met tekst een knop (aanklikbaar), zonder een gewone span.
        const el = document.createElement(heeftTekst ? "button" : "span");
        if (heeftTekst) {
            el.type = "button";
            el.addEventListener("click", (e) => {
                if (afstelModus) return;            // in afstelmodus is klikken slepen
                e.stopPropagation();
                openKaartVenster(info);
            });
        }
        el.className = "kaart-plaats kaart-" + plaats.soort + (heeftTekst ? " kaart-klikbaar" : "");
        // Een gewoon percentage van de kaart; de zoom zit op de laag.
        el.style.left = pos.x + "%";
        el.style.top = pos.y + "%";
        el.dataset.naam = plaats.naam;

        // Stad: rondje; berg: driehoekje; water met merk: blauw rondje. Die
        // staan op het punt zelf; de naam staat aan de kant uit het veld kant
        // (standaard rechts).
        if (heeftKaartMerk(plaats)) {
            el.dataset.kant = kaartKant(pos);
            el.classList.add("met-merk", "kant-" + el.dataset.kant);
            const merk = document.createElement("span");
            merk.className = "kaart-merk";
            merk.setAttribute("aria-hidden", "true");
            el.appendChild(merk);
        }
        const naam = document.createElement("span");
        naam.className = "kaart-naam";
        // "\n" in de naam = nieuwe regel op de kaart.
        plaats.naam.split("\n").forEach((regel, i) => {
            if (i > 0) naam.appendChild(document.createElement("br"));
            naam.appendChild(document.createTextNode(regel));
        });
        el.appendChild(naam);

        laag.appendChild(el);
    });
}

// --- Kaart met tijden: "Wie regeerde waar?" -----------------------------------
// Bovenaan een knop per tijd (veld knop); de eerste is actief bij openen. Per
// tijd gebieden: SVG-vlakken (vlakken: lijsten van [x, y] in procenten van de
// kaart) in de kleur van het gebied, en een legenda (veld legenda, per tijd-id).
// De vulling staat in een eigen SVG met mix-blend-mode: color (zie style.css),
// de randen in een tweede SVG erboven, in de gewone kleur. Daaroverheen per
// streek een label (veld streken): de streeknaam, met daaronder de heerser van
// de actieve tijd in de kleur van zijn gebied. Alles staat in .kaart-laag, dus
// het groeit mee bij zoomen. Tikken op een vlak (ook door een label heen)
// opent het gewone venstertje, met vensterTitel als kop.
const SVG_NS = "http://www.w3.org/2000/svg";
let actieveKaartTijd = 0;

function bouwKaartTijden(kaart) {
    const houder = document.getElementById("kaart-tijden");
    if (!houder) return;
    houder.innerHTML = "";
    houder.style.display = kaart.tijden ? "" : "none";
    if (!kaart.tijden) return;
    kaart.tijden.forEach((tijd, i) => {
        const knop = document.createElement("button");
        knop.type = "button";
        knop.className = "kaart-tijd-knop" + (i === actieveKaartTijd ? " actief" : "");
        knop.textContent = tijd.knop;
        knop.setAttribute("aria-pressed", i === actieveKaartTijd ? "true" : "false");
        knop.addEventListener("click", () => {
            if (i === actieveKaartTijd) return;
            sluitKaartVenster();
            toonKaartTijd(kaart, i, true);
        });
        houder.appendChild(knop);
    });
}

// Tekent de gebieden van tijd nr. i. overgang = kort invagen (bij wisselen).
function toonKaartTijd(kaart, i, overgang) {
    const laag = document.querySelector("#ontdek-kaart .kaart-gebieden");
    const tijd = kaart.tijden && kaart.tijden[i];
    if (!laag || !tijd) return;
    actieveKaartTijd = i;
    laag.innerHTML = "";

    function maakSvg(klasse) {
        const s = document.createElementNS(SVG_NS, "svg");
        s.setAttribute("class", "kaart-vlakken " + klasse);
        s.setAttribute("viewBox", "0 0 100 100");
        s.setAttribute("preserveAspectRatio", "none");
        s.setAttribute("aria-hidden", "true");
        laag.appendChild(s);
        return s;
    }
    const svg = maakSvg("kaart-vlakken-vulling");     // vangt de tikken
    const randen = maakSvg("kaart-vlakken-randen");

    tijd.gebieden.forEach((gebied) => {
        const info = { naam: gebied.vensterTitel || gebied.naam, tekst: gebied.tekst,
            bijbelplaats: gebied.bijbelplaats, woordenboek: gebied.woordenboek };
        gebied.vlakken.forEach((vlak) => {
            const poly = document.createElementNS(SVG_NS, "polygon");
            poly.setAttribute("points", vlak.map((p) => p[0] + "," + p[1]).join(" "));
            poly.setAttribute("class", "kaart-vlak-gebied");
            poly.style.setProperty("--gebied-kleur", gebied.kleur);
            poly.dataset.gebied = gebied.id;
            poly.addEventListener("click", (e) => {
                e.stopPropagation();
                openKaartVenster(info);
            });
            svg.appendChild(poly);
            const rand = poly.cloneNode(false);
            rand.setAttribute("class", "kaart-vlak-rand");
            randen.appendChild(rand);
        });
        // De losse heersersnaam (veld label) staat bewust niet op de kaart:
        // de streeklabels hieronder en het venster (vensterTitel) noemen hem.
    });

    // Streeklabels: het ankerpunt (x, y) is de onderkant van de streeknaam,
    // de heerser staat er direct onder. Klikken gaan erdoorheen.
    const metRegels = (el, tekst) => String(tekst).split("\n").forEach((regel, n) => {
        if (n > 0) el.appendChild(document.createElement("br"));
        el.appendChild(document.createTextNode(regel));
    });
    (kaart.streken || []).forEach((s) => {
        const label = document.createElement("div");
        label.className = "kaart-streeklabel";
        label.style.left = s.x + "%";
        label.style.top = s.y + "%";
        label.dataset.naam = s.naam;
        const naam = document.createElement("span");
        naam.className = "kaart-streeklabel-naam";
        metRegels(naam, s.naam);
        label.appendChild(naam);
        const h = s.heersers && s.heersers[tijd.id];
        if (h) {
            const gebied = tijd.gebieden.find((g) => g.id === h[1]);
            const heerser = document.createElement("span");
            heerser.className = "kaart-streeklabel-heerser";
            heerser.dataset.gebied = h[1];
            if (gebied) heerser.style.setProperty("--gebied-kleur", gebied.kleur);
            else console.warn(`Kaart: streek "${kaartNaamPlat(s.naam)}" noemt onbekend gebied "${h[1]}".`);
            metRegels(heerser, h[0]);
            label.appendChild(heerser);
        }
        laag.appendChild(label);
    });

    // Legenda voor deze tijd: per regel een kleurvlakje met tekst.
    const legenda = document.getElementById("kaart-legenda");
    const regels = kaart.legenda && kaart.legenda[tijd.id];
    if (legenda) {
        legenda.innerHTML = "";
        legenda.style.display = regels ? "" : "none";
        (regels || []).forEach((r) => {
            const regel = document.createElement("div");
            regel.className = "kaart-legenda-regel";
            const vlakje = document.createElement("span");
            vlakje.className = "kaart-legenda-kleur";
            vlakje.style.setProperty("--gebied-kleur", r.kleur);
            const tekst = document.createElement("span");
            tekst.textContent = r.tekst;
            regel.append(vlakje, tekst);
            legenda.appendChild(regel);
        });
    }

    laag.classList.remove("kaart-tijd-in");
    if (overgang) {
        void laag.offsetWidth;          // animatie opnieuw laten beginnen
        laag.classList.add("kaart-tijd-in");
    }
    document.querySelectorAll("#kaart-tijden .kaart-tijd-knop").forEach((k, n) => {
        k.classList.toggle("actief", n === i);
        k.setAttribute("aria-pressed", n === i ? "true" : "false");
    });
}

// Het venstertje bij een plaats met tekst. Sluiten: kruisje, klik ernaast of Esc.
function openKaartVenster(plaats) {
    const venster = document.getElementById("kaart-venster");
    if (!venster) return;
    document.getElementById("kaart-venster-naam").textContent = kaartNaamPlat(plaats.naam);
    document.getElementById("kaart-venster-tekst").innerHTML = String(plaats.tekst)
        .split(/\n\s*\n/).filter((a) => a.trim() !== "").map((a) => `<p>${a}</p>`).join("");
    // Bijbelplaats klein en cursief onder de tekst; leeg = niet tonen.
    const plaatsEl = document.getElementById("kaart-venster-plaats");
    if (plaatsEl) {
        plaatsEl.textContent = plaats.bijbelplaats || "";
        plaatsEl.style.display = plaats.bijbelplaats ? "" : "none";
    }
    // Link naar het woordenboek; alleen als het lemma echt bestaat.
    const woordEl = document.getElementById("kaart-venster-woord");
    if (woordEl) {
        const lemma = plaats.woordenboek ? vindWoordenboekLemma(plaats.woordenboek) : null;
        if (plaats.woordenboek && !lemma) {
            console.warn(`Kaart: woordenboeklemma "${plaats.woordenboek}" niet gevonden.`);
        }
        woordEl.dataset.term = lemma ? lemma.term : "";
        woordEl.style.display = lemma ? "" : "none";
    }
    // Link naar een andere kaart; alleen als die kaart echt bestaat.
    const kaartEl = document.getElementById("kaart-venster-kaart");
    if (kaartEl) {
        const doel = plaats.naarKaart && vindKaart(plaats.naarKaart.id);
        if (plaats.naarKaart && !doel) {
            console.warn(`Kaart: naarKaart "${plaats.naarKaart.id}" niet gevonden.`);
        }
        kaartEl.dataset.kaart = doel ? plaats.naarKaart.id : "";
        kaartEl.textContent = doel ? plaats.naarKaart.tekst + " \u2192" : "";
        kaartEl.style.display = doel ? "" : "none";
    }
    venster.style.display = "flex";
}

// Een lemma uit het woordenboek op term (een verwijzing naar elders volgt hij).
// Staat de term niet in het woordenboek zelf, dan zoekt hij in de andere
// lexicons (Wie is wie), zoals "Keizer" en "Koning (onder Rome)" bij Bestuur
// en rechtspraak.
function vindWoordenboekLemma(term) {
    let e = ONTDEK_WOORDENBOEK.find((d) => d.term === term);
    if (e && e.verwijstNaar) {
        const doel = vindOntdekOnderwerp(e.verwijstNaar);
        e = doel && (doel.inhoud || []).find((d) => d.term === term && !d.verwijstNaar);
    }
    if (!e) {
        for (const rubriek of ontdekRubrieken) {
            for (const o of rubriek.onderwerpen || []) {
                if (o.type !== "lexicon") continue;
                e = (o.inhoud || []).find((d) => d.term === term && !d.verwijstNaar);
                if (e) return e;
            }
        }
    }
    return e || null;
}

// Opent één woordenboeklemma in het gewone detailscherm. Het venstertje gaat
// dicht; Terug (navigatiestack) brengt het kind weer bij de kaart.
function openWoordenboekLemma(term) {
    const lemma = vindWoordenboekLemma(term);
    if (!lemma) return;
    sluitKaartVenster();
    const titel = document.getElementById("ontdek-detail-titel");
    if (titel) titel.textContent = "Woordenboek";
    const houder = document.getElementById("ontdek-detail");
    if (houder) houder.innerHTML = rendeerOntdekInhoud({ type: "lexicon", inhoud: [lemma] });
    gaNaarScherm("ontdek-detail-scherm");
    const box = document.querySelector("#ontdek-detail-scherm .quiz-box");
    if (box) box.scrollTop = 0;
}
function sluitKaartVenster() {
    const venster = document.getElementById("kaart-venster");
    if (venster) venster.style.display = "none";
}
// --- Kaart: inzoomen en schuiven ---------------------------------------------
// De laag met afbeelding en namen vergroot (transform op .kaart-laag), dus
// de namen groeien mee en blijven precies op hun plek. De stand staat in
// kaartZoom: z = factor (1 tot KAART_ZOOM_MAX), x en y = verschuiving van de
// kaart in procenten van zijn eigen breedte en hoogte (0 of negatief). In
// procenten, zodat de stand klopt als het scherm van grootte verandert.
//
// Bediening: muiswiel = zoomen rond de muis, slepen = schuiven; op een
// aanraakscherm knijpen met twee vingers = zoomen, één vinger = schuiven.
// Knoppen + / − / Hele kaart rechtsonder. Een beweging van meer dan een paar
// pixels telt als slepen; de klik die daarna volgt, wordt opgevangen, zodat
// slepen nooit per ongeluk een naam opent. In afstelmodus staat de zoom uit.
const KAART_ZOOM_MAX = 2;
const kaartZoom = { z: 1, x: 0, y: 0 };

function zetKaartZoom(z, x, y, anim) {
    const houder = document.getElementById("ontdek-kaart");
    if (!houder) return;
    z = Math.min(KAART_ZOOM_MAX, Math.max(1, z));
    // Nooit buiten de kaart: de linker-/bovenrand blijft op of links/boven
    // de rand van het vlak, de rechter-/onderrand op of rechts/onder ervan.
    x = Math.min(0, Math.max(100 * (1 - z), x));
    y = Math.min(0, Math.max(100 * (1 - z), y));
    kaartZoom.z = z; kaartZoom.x = x; kaartZoom.y = y;
    houder.classList.toggle("kaart-anim", !!anim);
    houder.style.setProperty("--kz", z);
    houder.style.setProperty("--kx", x + "%");
    houder.style.setProperty("--ky", y + "%");
    houder.classList.toggle("kaart-ingezoomd", z > 1.001);
    const knoppen = document.getElementById("kaart-zoom");
    if (knoppen) {
        knoppen.querySelector('[data-zoom="in"]').disabled = z >= KAART_ZOOM_MAX - 0.001;
        knoppen.querySelector('[data-zoom="uit"]').disabled = z <= 1.001;
        knoppen.querySelector('[data-zoom="heel"]').disabled = z <= 1.001;
    }
}

// Zoomt naar factor z, zo dat het punt (px, py) — in pixels binnen de kaart —
// op dezelfde plek op het scherm blijft.
function zoomKaartRond(z, px, py, anim) {
    const houder = document.getElementById("ontdek-kaart");
    if (!houder) return;
    const r = houder.getBoundingClientRect();
    const fx = px / r.width * 100, fy = py / r.height * 100;
    const cx = (fx - kaartZoom.x) / kaartZoom.z, cy = (fy - kaartZoom.y) / kaartZoom.z;
    z = Math.min(KAART_ZOOM_MAX, Math.max(1, z));
    zetKaartZoom(z, fx - cx * z, fy - cy * z, anim);
}

(function koppelKaartZoom() {
    const houder = document.getElementById("ontdek-kaart");
    if (!houder) return;

    // Muiswiel: zoomen rond de muispositie.
    houder.addEventListener("wheel", (e) => {
        if (afstelModus) return;
        e.preventDefault();
        const stap = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
        const r = houder.getBoundingClientRect();
        zoomKaartRond(kaartZoom.z * Math.exp(-stap * 0.0015), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });

    // Slepen en knijpen via pointer events (muis, vinger en pen).
    const wijzers = new Map();     // pointerId -> { x, y }
    let gebaar = null;
    let gesleept = false;

    // De afmetingen van de kaart worden bij elk gebaar en bij elke beweging
    // vers opgevraagd (nooit onthouden): in fullscreen, na draaien of na een
    // resize is het vlak anders groot. Het midden tussen twee vingers wordt
    // daarom in procenten van de kaart onthouden, niet in pixels.
    function kaartRect() {
        return houder.getBoundingClientRect();
    }
    function startGebaar() {
        const r = kaartRect();
        const p = [...wijzers.values()];
        if (p.length === 1) {
            gebaar = { soort: "schuif", sx: p[0].x, sy: p[0].y, x0: kaartZoom.x, y0: kaartZoom.y };
        } else if (p.length >= 2) {
            const fx0 = ((p[0].x + p[1].x) / 2 - r.left) / r.width * 100;
            const fy0 = ((p[0].y + p[1].y) / 2 - r.top) / r.height * 100;
            gebaar = {
                soort: "knijp", z0: kaartZoom.z,
                d0: Math.max(1, Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y)),
                // Het kaartpunt (in % van de hele kaart) onder het begin-midden.
                cx: (fx0 - kaartZoom.x) / kaartZoom.z,
                cy: (fy0 - kaartZoom.y) / kaartZoom.z
            };
        } else {
            gebaar = null;
        }
    }
    houder.addEventListener("pointerdown", (e) => {
        if (afstelModus) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        // De eerste vinger van een nieuwe aanraking (isPrimary): oude wijzers
        // die nooit een pointerup of pointercancel kregen, mogen een nieuw
        // gebaar niet verstoren.
        if (e.isPrimary) wijzers.clear();
        if (wijzers.size === 0) gesleept = false;
        wijzers.set(e.pointerId, { x: e.clientX, y: e.clientY, soort: e.pointerType });
        startGebaar();
    });

    houder.addEventListener("pointermove", (e) => {
        if (!wijzers.has(e.pointerId) || !gebaar) return;
        wijzers.set(e.pointerId, { x: e.clientX, y: e.clientY, soort: e.pointerType });
        const r = kaartRect();
        if (!r.width || !r.height) return;
        if (gebaar.soort === "schuif") {
            const dx = e.clientX - gebaar.sx, dy = e.clientY - gebaar.sy;
            if (!gesleept) {
                // Drempel: een klein trillen bij een tik telt niet als slepen.
                const drempel = e.pointerType === "mouse" ? 4 : 10;
                if (Math.hypot(dx, dy) < drempel) return;
                gesleept = true;
                try { houder.setPointerCapture(e.pointerId); } catch (err) { /* niet nodig */ }
            }
            houder.classList.add("kaart-sleept");
            zetKaartZoom(kaartZoom.z, gebaar.x0 + dx / r.width * 100, gebaar.y0 + dy / r.height * 100);
        } else {
            gesleept = true;
            try { houder.setPointerCapture(e.pointerId); } catch (err) { /* niet nodig */ }
            const p = [...wijzers.values()];
            const d = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y);
            const fx = ((p[0].x + p[1].x) / 2 - r.left) / r.width * 100;
            const fy = ((p[0].y + p[1].y) / 2 - r.top) / r.height * 100;
            const z = Math.min(KAART_ZOOM_MAX, Math.max(1, gebaar.z0 * d / gebaar.d0));
            // Het kaartpunt dat onder het begin-midden lag, blijft onder de vingers.
            zetKaartZoom(z, fx - gebaar.cx * z, fy - gebaar.cy * z);
        }
    });

    function laatLos(e) {
        if (!wijzers.has(e.pointerId)) return;
        wijzers.delete(e.pointerId);
        // Blijft er één vinger over na het knijpen, dan schuift die verder.
        startGebaar();
        if (wijzers.size === 0) houder.classList.remove("kaart-sleept");
    }

    // Fullscreen aan/uit, draaien of een andere venstergrootte: de huidige
    // zoomstand opnieuw toepassen, zodat de grenzen voor schuiven kloppen met
    // het nieuwe vlak. Een lopend gebaar wordt niet afgebroken (een resize kan
    // midden in een knijpbeweging komen), maar begint opnieuw vanaf de huidige
    // stand en de huidige vingerposities.
    function herberekenKaart() {
        zetKaartZoom(kaartZoom.z, kaartZoom.x, kaartZoom.y);
        if (gebaar) startGebaar();
    }
    document.addEventListener("fullscreenchange", herberekenKaart);
    document.addEventListener("webkitfullscreenchange", herberekenKaart);
    window.addEventListener("resize", herberekenKaart);
    window.addEventListener("orientationchange", herberekenKaart);
    houder.addEventListener("pointerup", laatLos);
    houder.addEventListener("pointercancel", laatLos);

    // Na slepen of knijpen geen klik: een naam opent alleen bij een echte tik.
    houder.addEventListener("click", (e) => {
        if (gesleept) {
            e.stopPropagation();
            e.preventDefault();
            gesleept = false;
        }
    }, true);

    // Knoppen + / − / Hele kaart.
    const knoppen = document.getElementById("kaart-zoom");
    if (knoppen) {
        knoppen.addEventListener("click", (e) => {
            const b = e.target.closest("button[data-zoom]");
            if (!b || afstelModus) return;
            const r = houder.getBoundingClientRect();
            if (b.dataset.zoom === "heel") zetKaartZoom(1, 0, 0, true);
            else zoomKaartRond(kaartZoom.z * (b.dataset.zoom === "in" ? 1.5 : 1 / 1.5), r.width / 2, r.height / 2, true);
        });
    }
})();

// --- Diagnose: ?gebaren=aan -------------------------------------------------
// Alleen met die parameter in de adresbalk. Een klein lijstje rechtsboven
// toont de binnenkomende pointer- en touch-events: soort, vingers, het
// element waarop ze landen, en pointercancel opvallend in rood. Opeenvolgende
// move-events worden samengevat (×aantal), anders loopt het lijstje vol.
// Bovenaan staan fullscreen, vensterformaat, kaartformaat en zoomstand.
(function gebarenDiagnose() {
    if (new URLSearchParams(window.location.search).get("gebaren") !== "aan") return;
    const paneel = document.createElement("div");
    paneel.id = "gebaren-diagnose";
    paneel.innerHTML = '<div class="gd-kop"></div><div class="gd-regels"></div>';
    document.body.appendChild(paneel);
    const kop = paneel.querySelector(".gd-kop");
    const lijst = paneel.querySelector(".gd-regels");
    const MAX = 16;
    let laatste = null;

    function doelNaam(el) {
        if (!el || !el.tagName) return "?";
        if (el.id) return "#" + el.id;
        const plaats = el.closest && el.closest(".kaart-plaats");
        if (plaats) return "naam:" + kaartNaamPlat(plaats.dataset.naam || "");
        const k = typeof el.className === "string" && el.className.split(" ")[0];
        return el.tagName.toLowerCase() + (k ? "." + k : "");
    }
    function toonKop() {
        const k = document.getElementById("ontdek-kaart");
        const r = k ? k.getBoundingClientRect() : null;
        kop.textContent =
            "fs:" + (document.fullscreenElement ? document.fullscreenElement.tagName.toLowerCase() : "nee") +
            " venster:" + innerWidth + "x" + innerHeight +
            " kaart:" + (r ? Math.round(r.width) + "x" + Math.round(r.height) : "-") +
            " zoom:" + kaartZoom.z.toFixed(2) + " (" + kaartZoom.x.toFixed(0) + "," + kaartZoom.y.toFixed(0) + ")";
    }
    function regel(tekst, sleutel, rood) {
        if (laatste && laatste.sleutel === sleutel && sleutel.indexOf("move") >= 0) {
            laatste.aantal++;
            laatste.el.textContent = tekst + " ×" + laatste.aantal;
        } else {
            const el = document.createElement("div");
            el.textContent = tekst;
            if (rood) el.className = "gd-rood";
            lijst.insertBefore(el, lijst.firstChild);
            while (lijst.childNodes.length > MAX) lijst.removeChild(lijst.lastChild);
            laatste = { sleutel, el, aantal: 1 };
        }
        toonKop();
    }
    ["pointerdown", "pointermove", "pointerup", "pointercancel", "gotpointercapture", "lostpointercapture"].forEach((type) => {
        document.addEventListener(type, (e) => {
            const t = type.replace("pointer", "p.") + " " + e.pointerType + " id" + e.pointerId + " → " + doelNaam(e.target);
            regel(t, type + e.pointerId + doelNaam(e.target), type === "pointercancel");
        }, { capture: true, passive: true });
    });
    ["touchstart", "touchmove", "touchend", "touchcancel"].forEach((type) => {
        document.addEventListener(type, (e) => {
            const t = type.replace("touch", "t.") + " vingers:" + e.touches.length + " → " + doelNaam(e.target) +
                (e.cancelable ? "" : " (niet annuleerbaar)");
            regel(t, type + e.touches.length + doelNaam(e.target), type === "touchcancel");
        }, { capture: true, passive: true });
    });
    ["fullscreenchange", "resize", "orientationchange"].forEach((type) => {
        (type === "fullscreenchange" ? document : window).addEventListener(type, () => regel("** " + type, type + Date.now(), false));
    });
    toonKop();
})();

(function koppelKaartVenster() {
    const venster = document.getElementById("kaart-venster");
    if (!venster) return;
    // Klik op de donkere achtergrond (niet in het vak) sluit; het kruisje ook.
    venster.addEventListener("click", (e) => {
        if (e.target === venster || e.target.closest(".kaart-venster-sluit")) sluitKaartVenster();
        const woord = e.target.closest("#kaart-venster-woord");
        if (woord && woord.dataset.term) openWoordenboekLemma(woord.dataset.term);
        const naar = e.target.closest("#kaart-venster-kaart");
        if (naar && naar.dataset.kaart) volgKaartLink(naar.dataset.kaart);
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && venster.style.display !== "none") sluitKaartVenster();
    });
})();

// Afstelmodus voor de kaart: namen slepen, posities zien en exporteren.
// Eigen paneel (#kaart-afstel-paneel), los van het Schatkamer-paneel.
function initKaartAfstel() {
    const houder = document.getElementById("ontdek-kaart");
    if (!houder || houder.dataset.afstelKlaar) return;
    houder.dataset.afstelKlaar = "1";

    const paneel = document.createElement("div");
    paneel.id = "kaart-afstel-paneel";
    paneel.innerHTML =
        '<strong>Afstelmodus kaart</strong>' +
        '<div id="kaart-afstel-info">Sleep een naam om hem te verplaatsen.</div>' +
        '<div class="afstel-hint">Slepen = verplaatsen &middot; pijltjes = 0,1% (Shift = 1%)</div>' +
        '<div class="afstel-hint">Naam van stad of berg: knoppen hieronder, of R / L / B / O</div>' +
        '<div class="afstel-knoppen kaart-afstel-kant">' +
        KAART_KANTEN.map((k) => '<button type="button" data-kant="' + k + '">' + k + '</button>').join("") +
        '</div>' +
        '<div class="afstel-knoppen">' +
        '<button type="button" id="kaart-afstel-export">Exporteer posities</button>' +
        '<button type="button" id="kaart-afstel-reset">Reset</button></div>' +
        '<textarea id="kaart-afstel-uitvoer" readonly style="display:none"></textarea>';
    document.getElementById("ontdek-kaart-scherm").appendChild(paneel);
    const infoEl = paneel.querySelector("#kaart-afstel-info");
    const uitvoerEl = paneel.querySelector("#kaart-afstel-uitvoer");

    let sel = null;
    const plaatsVan = (el) => actieveKaart.plaatsen.find((p) => p.naam === el.dataset.naam);
    const kantKnoppen = paneel.querySelectorAll(".kaart-afstel-kant button");
    function toonInfo() {
        // Kantknoppen alleen bruikbaar bij een stad of berg; de actieve oplichten.
        kantKnoppen.forEach((b) => {
            b.disabled = !(sel && sel.dataset.kant);
            b.classList.toggle("actief", !!sel && b.dataset.kant === sel.dataset.kant);
        });
        if (!sel) { infoEl.textContent = "Sleep een naam om hem te verplaatsen."; return; }
        infoEl.innerHTML = "<b>" + kaartNaamPlat(sel.dataset.naam) + "</b><br>x: " +
            parseFloat(sel.style.left).toFixed(2) + " &middot; y: " + parseFloat(sel.style.top).toFixed(2) +
            (sel.dataset.kant ? " &middot; kant: " + sel.dataset.kant : "");
    }
    function bewaar(el) {
        const map = leesKaartAfstel();
        const pos = { x: +parseFloat(el.style.left).toFixed(2), y: +parseFloat(el.style.top).toFixed(2) };
        if (el.dataset.kant) pos.kant = el.dataset.kant;
        map[kaartAfstelSleutel(actieveKaart, plaatsVan(el))] = pos;
        schrijfKaartAfstel(map);
    }
    function zetKant(kant) {
        if (!sel || !sel.dataset.kant || !KAART_KANTEN.includes(kant)) return;
        sel.classList.remove("kant-" + sel.dataset.kant);
        sel.dataset.kant = kant;
        sel.classList.add("kant-" + kant);
        bewaar(sel); toonInfo();
    }
    kantKnoppen.forEach((b) => b.addEventListener("click", () => zetKant(b.dataset.kant)));
    function selecteer(el) {
        if (sel) sel.classList.remove("afstel-geselecteerd");
        sel = el;
        if (sel) sel.classList.add("afstel-geselecteerd");
        toonInfo();
    }

    houder.addEventListener("pointerdown", (e) => {
        const el = e.target.closest(".kaart-plaats");
        if (!el) { selecteer(null); return; }
        e.preventDefault();
        selecteer(el);
        const r = houder.getBoundingClientRect();
        const startX = parseFloat(el.style.left), startY = parseFloat(el.style.top);
        const muisX = e.clientX, muisY = e.clientY;
        let gesleept = false;
        function beweeg(ev) {
            gesleept = true;
            el.style.left = (startX + (ev.clientX - muisX) / r.width * 100).toFixed(2) + "%";
            el.style.top  = (startY + (ev.clientY - muisY) / r.height * 100).toFixed(2) + "%";
            toonInfo();
        }
        function los() {
            document.removeEventListener("pointermove", beweeg);
            document.removeEventListener("pointerup", los);
            if (gesleept) bewaar(el);
        }
        document.addEventListener("pointermove", beweeg);
        document.addEventListener("pointerup", los);
    });

    document.addEventListener("keydown", (e) => {
        if (!sel || huidigScherm !== "ontdek-kaart-scherm") return;
        const toetsKant = { r: "rechts", l: "links", b: "boven", o: "onder" }[e.key.toLowerCase()];
        if (toetsKant) { e.preventDefault(); zetKant(toetsKant); return; }
        const stap = e.shiftKey ? 1 : 0.1;
        const d = { ArrowLeft: [-stap, 0], ArrowRight: [stap, 0], ArrowUp: [0, -stap], ArrowDown: [0, stap] }[e.key];
        if (!d) return;
        e.preventDefault();
        sel.style.left = (parseFloat(sel.style.left) + d[0]).toFixed(2) + "%";
        sel.style.top  = (parseFloat(sel.style.top)  + d[1]).toFixed(2) + "%";
        bewaar(sel); toonInfo();
    });

    // Export: de plaatsen-regels zoals ze in ontdekken-inhoud.js staan, met
    // de huidige posities (afgesteld of uit de config).
    paneel.querySelector("#kaart-afstel-export").addEventListener("click", () => {
        const map = leesKaartAfstel();
        // kant alleen bij een plaats met merkje, en alleen als hij niet de
        // standaard is; merk alleen bij water dat er een heeft.
        const regels = actieveKaart.plaatsen.map((p) => {
            const pos = Object.assign({}, p, map[kaartAfstelSleutel(actieveKaart, p)] || {});
            const kant = heeftKaartMerk(p) ? kaartKant(pos) : "rechts";
            return '        { naam: ' + JSON.stringify(p.naam) + ', soort: ' + JSON.stringify(p.soort) +
                ', x: ' + (+pos.x) + ', y: ' + (+pos.y) +
                (p.soort === "water" && p.merk === true ? ', merk: true' : '') +
                (kant !== "rechts" ? ', kant: ' + JSON.stringify(kant) : '') +
                (p.tekstVan ? ', tekstVan: ' + JSON.stringify(p.tekstVan) : '') +
                (p.tekst || !p.tekstVan ? ', tekst: ' + JSON.stringify(p.tekst || "") : '') +
                (p.bijbelplaats ? ', bijbelplaats: ' + JSON.stringify(p.bijbelplaats) : '') +
                (p.woordenboek ? ', woordenboek: ' + JSON.stringify(p.woordenboek) : '') +
                (p.naarKaart ? ', naarKaart: { id: ' + JSON.stringify(p.naarKaart.id) + ', tekst: ' + JSON.stringify(p.naarKaart.tekst) + ' }' : '') + ' }';
        });
        uitvoerEl.value = regels.join(",\n");
        uitvoerEl.style.display = "block";
        uitvoerEl.select();
    });
    paneel.querySelector("#kaart-afstel-reset").addEventListener("click", () => {
        const map = leesKaartAfstel();
        actieveKaart.plaatsen.forEach((p) => delete map[kaartAfstelSleutel(actieveKaart, p)]);
        schrijfKaartAfstel(map);
        bouwKaart(houder, actieveKaart);
        selecteer(null);
        uitvoerEl.style.display = "none";
    });
}

// --- Verborgen Schat: de vlag -----------------------------------------------
// "verborgenschat_voltooid" bepaalt of de gelijknamige rubriek in Ontdekken open
// staat. Wordt ook gelezen door de diamanten kist op het startscherm en door de
// schatkamer.
function isVerborgenSchatOntgrendeld() {
    return localStorage.getItem(profielSleutel("verborgenschat_voltooid")) === "waar";
}

// =========================
// NALEZEN (read-only browser)
// Toont de bestaande vragen per boek + niveau, met hun antwoord/bijbelplaats/
// uitleg. Leest RECHTSTREEKS uit vragenData; gebruikt onBoek/onNiveau uit
// Oefenen & nalezen. Raakt quiz-/pool-/win-/scorelogica niet aan.
// =========================
// Bouwt de genummerde lijst rechtstreeks uit vragenData[onBoek][onNiveau].
// Read-only: leest alleen; kopieert niets. Een 💡-teken markeert vragen met uitleg.
function bouwVuLijst() {
    const titel = document.getElementById("vu-lijst-titel");
    if (titel) titel.textContent = boekNiveauTitel(onBoek, onNiveau);

    const houder = document.getElementById("vu-lijst");
    if (!houder) return;
    houder.innerHTML = "";

    const pool = (vragenData[onBoek] && vragenData[onBoek][onNiveau]) || [];
    pool.forEach((q, i) => {
        const rij = document.createElement("button");
        rij.type = "button";
        rij.className = "vu-item";
        rij.onclick = () => openVuDetail(i);
        const merk = q.uitleg ? ' <span class="vu-merk">💡 uitleg</span>' : "";
        rij.innerHTML = `<span class="vu-nr">${i + 1}.</span><span class="vu-vraag">${q.vraag}</span>${merk}`;
        houder.appendChild(rij);
    });
}
// Opent de uitlegpagina voor één vraag uit de huidige lijst. Read-only: leest
// rechtstreeks uit vragenData. Toont vraag, juist antwoord, bijbelplaats en
// (optioneel) de uitleg.
function openVuDetail(index) {
    const pool = (vragenData[onBoek] && vragenData[onBoek][onNiveau]) || [];
    const q = pool[index];
    if (!q) return;

    let html = `<h3 class="naslag-kop">${q.vraag}</h3>`;
    html += `<p class="naslag-item"><span class="naslag-term">Het goede antwoord:</span> ${q.correct}</p>`;
    html += bijbelplaatsHtml(q.bijbelplaats);
    if (q.uitleg) {
        // Splits de uitleg op LEGE regels (blanco regel = nieuwe alinea), zodat
        // langere teksten met nette witregels tussen de alinea's verschijnen.
        // Een losse regelafbreking bínnen een alinea splitst dus niet.
        const alineas = q.uitleg.split(/\n\s*\n/).filter((a) => a.trim() !== "");
        html += `<div class="uitleg">` + alineas.map((a) => `<p>${a}</p>`).join("") + `</div>`;
    } else {
        html += `<div class="vu-geen-uitleg">Nog geen extra uitleg bij deze vraag.</div>`;
    }

    const houder = document.getElementById("vu-detail");
    if (houder) houder.innerHTML = html;

    gaNaarScherm("vu-detail-scherm");

    // Bovenaan beginnen (anders blijft de scrollpositie van een vorige vraag staan).
    const box = document.querySelector("#vu-detail-scherm .quiz-box");
    if (box) box.scrollTop = 0;
}

// =========================
// SCHATKAMER (TROFEEËNKAMER) — config-gedreven en herbruikbaar
// Eigen scherm dat de verdiende trofeeën van één vitrine toont. Zelfde aan/uit-
// patroon als de andere overlays. De win-logica (trofee_<boek>) blijft
// ongemoeid; dit scherm leest die data alleen uit localStorage.
//
// Eén vitrine = één config-object (hieronder). bouwVitrine() bouwt de inhoud
// volledig uit dat object op. Een tweede vitrine is dus puur een extra config-
// object met dezelfde vorm; er is geen nieuwe code nodig.
//
// Vorm van een config-object:
//   achtergrond  : pad naar de achtergrondafbeelding van de vitrine
//   trofeeBodem  : verticale bodem van de trofeeën (% van de vitrinehoogte)
//   naamMidden   : verticaal midden van de naamplaten (% vanaf boven)
//   naamBreedte  : breedte van het naamvak (%)
//   naamHoogte   : hoogte van het naamvak (%)
//   nissen[]     : per nis (links → rechts):
//       x          : horizontaal midden van de nis (%)
//       trofeeHoogte: hoogte van de trofee (% van de vitrinehoogte)
//       naamX      : horizontaal midden van de naamplaat (%)
//       naamGrootte: lettergrootte van de naam (CSS-waarde)
//       naam       : tekst op de naamplaat
//       sleutel    : localStorage-sleutel met de stand (geen/brons/zilver/goud)
//       basis      : basisnaam van de afbeelding; -<stand>.png volgt daaruit
//
// Optionele velden (gebruikt door de nieuwe NT-vitrines; alle vijf vitrines
// tekenen nu hun boeknamen als losse .sk-naam-labels uit de config):
//   verhouding       : aspect-ratio van de vitrine-doos (CSS-waarde, bv.
//                      "3 / 4" voor staande kunst). Weggelaten = 16:9 liggend.
//                      De doos krijgt deze verhouding zodat 'cover' de
//                      achtergrond zonder vervorming vult.
//   naamInAchtergrond: true = de boeknamen staan al in de achtergrondafbeelding
//                      gebakken; bouwVitrine tekent dan geen losse naamplaten
//                      (voorkomt dubbele namen). De naamX/naamGrootte-velden
//                      blijven staan zodat losse labels later weer aan kunnen.
//   placeholderTitel : titel op het donkere placeholder-paneel zolang de
//                      achtergrondafbeelding nog niet bestaat
//   sfeer            : "altaar" geeft de vitrine een lichtinval-gloed (CSS)
//   schaduwBijGeen   : true = bij stand "geen" een donker silhouet tonen in
//                      plaats van de trofee te verbergen (voor vitrines zonder
//                      geschilderde lege sokkels in de achtergrond)
//   kleurViaFilter   : true = altijd de zilveren basisafbeelding laden en de
//                      stand via CSS-filters kleuren (zoals de prijzenkast op
//                      het startscherm). Nieuwe boeken hebben dan maar één
//                      afbeelding nodig: images/<basis>-zilver.png
//   per nis optioneel:
//       bodem  : eigen bodem (%) — overschrijft trofeeBodem (voor twee rijen)
//       naamY  : eigen verticaal midden van de naamplaat — overschrijft
//                naamMidden (voor twee rijen)
// =========================
// Naamloze 2x2-kunst (lege borden) -> de boeknamen komen nu als losse
// .sk-naam-labels uit de config, net als bij de andere vier vitrines (i18n).
// Geometrie overgenomen van algemeneBrievenVitrine (zelfde 3:4 2x2-opzet);
// posities zijn ruw — fijn afstellen met ?afstel=aan.
const evangelienVitrine = {
    achtergrond: "images/vitrine-evangelien.webp",
    verhouding: "3 / 4",                     // staande 2x2-kunst i.p.v. de standaard 16:9
    trofeeBodem: "12%",                      // onderste rij
    naamMidden:  "94%",                      // naamplaten onderste rij
    naamBreedte: "34%",
    naamHoogte:  "5%",
    nissen: [
        // Bovenste rij (2) — trofee- én labelposities afgesteld.
        { x: "31.18%", trofeeHoogte: "22%", bodem: "47.68%", naamX: "31.77%", naamY: "57.44%", naamGrootte: "1.98cqi", naam: "Matteüs",  sleutel: "trofee_matteus",  basis: "matteus"  },
        { x: "68.1%",  trofeeHoogte: "22%", bodem: "47.35%", naamX: "68.38%", naamY: "57.33%", naamGrootte: "1.98cqi", naam: "Marcus",   sleutel: "trofee_marcus",   basis: "marcus"   },
        // Onderste rij (2)
        { x: "31.18%", trofeeHoogte: "22%", bodem: "11.67%", naamX: "31.33%", naamY: "93.23%", naamGrootte: "1.98cqi", naam: "Lucas",    sleutel: "trofee_lucas",    basis: "lucas"    },
        { x: "67.81%", trofeeHoogte: "22%", bodem: "11.79%", naamX: "68.25%", naamY: "93.24%", naamGrootte: "1.98cqi", naam: "Johannes", sleutel: "trofee_johannes", basis: "johannes" }
    ]
};

// =========================
// SLEUTELCONVENTIE NT-BOEKEN — GEBUNDELD SCHEMA
// Bron: images/trofee-overzicht.md. De NT-zaal toont 14 trofeeën, waarbij
// dubbele en korte boeken zijn gebundeld tot één trofee (zodat elke
// vragenpool genoeg stof heeft). Elke trofee bewaart zijn stand in
// localStorage onder `trofee_<sleutel>` met waarde geen/brons/zilver/goud.
// De sleutel is kleine letters, geen spaties; bundels koppelen met een
// liggend streepje in de bestandsnaam en een underscore in de sleutel:
//   Korintiërs            -> korintiers-zilver.png         / trofee_korintiers
//   Kolossenzen & Filemon -> kolossenzen-filemon-zilver.png/ trofee_kolossenzen_filemon
//   Tessalonicenzen       -> tessalonicenzen-zilver.png    / trofee_tessalonicenzen
//   Timoteüs & Titus      -> timoteus-titus-zilver.png     / trofee_timoteus_titus
//   Petrus & Judas        -> petrus-judas-zilver.png       / trofee_petrus_judas
//   Brieven van Johannes  -> johannesbrieven-zilver.png    / trofee_johannesbrieven
// De `basis` in de config = de bestandsnaam zonder "-zilver.png".
// =========================

// --- Handelingen: één ereplek op een sokkel, centraal. Lege niche toont de
//     geschilderde sokkel (geen schaduwBijGeen); ruwe posities, fijn met afstel. ---
const handelingenVitrine = {
    achtergrond: "images/vitrine-handelingen.webp",
    placeholderTitel: "Handelingen",
    kleurViaFilter: true,
    trofeeBodem: "37%",
    naamMidden:  "88%",
    naamBreedte: "24%",
    naamHoogte:  "7%",
    nissen: [
        { x: "49.57%", trofeeHoogte: "42%", bodem: "26.22%", naamX: "49.7%", naamY: "90.83%", naamGrootte: "1.41cqi", naam: "Handelingen", sleutel: "trofee_handelingen", basis: "handelingen" }
    ]
};

// --- Paulusbrieven: gebundeld tot 8 trofeeën (zie trofee-overzicht.md),
//     in twee rijen van 4. Posities zijn voorlopig/benaderend — exact
//     uitlijnen op de geschilderde nissen gebeurt later in DevTools. ---
const paulusbrievenVitrine = {
    achtergrond: "images/vitrine-paulusbrieven.webp",
    placeholderTitel: "Paulusbrieven",
    kleurViaFilter: true,
    trofeeBodem: "14%",                       // onderste rij
    naamMidden:  "89%",                       // naamplaten onderste rij
    naamBreedte: "16%",
    naamHoogte:  "5%",
    nissen: [
        // Bovenste rij (4) — trofee- én labelposities afgesteld.
        { x: "21.29%", trofeeHoogte: "26%", bodem: "57.09%", naamX: "21.6%",  naamY: "48.96%", naamGrootte: "0.78cqi", naam: "Romeinen",       sleutel: "trofee_romeinen",            basis: "romeinen"            },
        { x: "39.55%", trofeeHoogte: "26%", bodem: "57.19%", naamX: "39.61%", naamY: "48.84%", naamGrootte: "0.83cqi", naam: "Korintiërs",     sleutel: "trofee_korintiers",          basis: "korintiers"          },
        { x: "59.96%", trofeeHoogte: "26%", bodem: "56.87%", naamX: "60.08%", naamY: "48.96%", naamGrootte: "0.94cqi", naam: "Galaten",        sleutel: "trofee_galaten",             basis: "galaten"             },
        { x: "78.1%",  trofeeHoogte: "26%", bodem: "57.2%",  naamX: "78.16%", naamY: "48.96%", naamGrootte: "0.89cqi", naam: "Efeziërs",       sleutel: "trofee_efeziers",            basis: "efeziers"            },
        // Onderste rij (4). "Kolossenzen" = Kol + Filemon; "Timoteüs" = 1-2 Tim + Titus (korte labels).
        { x: "21.52%", trofeeHoogte: "26%", bodem: "13.24%", naamX: "21.41%", naamY: "93.24%", naamGrootte: "0.83cqi", naam: "Filippenzen",    sleutel: "trofee_filippenzen",         basis: "filippenzen"         },
        { x: "39.43%", trofeeHoogte: "26%", bodem: "13.56%", naamX: "39.49%", naamY: "93.46%", naamGrootte: "0.78cqi", naam: "Kolossenzen",    sleutel: "trofee_kolossenzen_filemon", basis: "kolossenzen-filemon" },
        { x: "61.06%", trofeeHoogte: "26%", bodem: "13.67%", naamX: "59.78%", naamY: "93.24%", naamGrootte: "0.68cqi", naam: "Tessalonicenzen", sleutel: "trofee_tessalonicenzen",    basis: "tessalonicenzen"     },
        { x: "78.04%", trofeeHoogte: "26%", bodem: "12.91%", naamX: "78.48%", naamY: "93.35%", naamGrootte: "0.78cqi", naam: "Timoteüs",       sleutel: "trofee_timoteus_titus",      basis: "timoteus-titus"      }
    ]
};

// --- Algemene brieven: gebundeld tot 4 trofeeën (zie trofee-overzicht.md),
//     2x2-raster op staande (3:4) kunst. Lege niche toont de geschilderde
//     sokkel; posities ruw, fijn met afstel. "1-3 Johannes" = de drie
//     Johannesbrieven (sleutel trofee_johannesbrieven, NIET trofee_johannes). ---
const algemeneBrievenVitrine = {
    achtergrond: "images/vitrine-algemenebrieven.webp",
    verhouding: "3 / 4",                      // staande 2x2-kunst (zoals evangelienVitrine)
    placeholderTitel: "Algemene brieven",
    kleurViaFilter: true,
    trofeeBodem: "12%",                       // onderste rij
    naamMidden:  "94%",                       // naamplaten onderste rij
    naamBreedte: "34%",
    naamHoogte:  "5%",
    nissen: [
        // Bovenste rij (2) — trofee- én labelposities afgesteld.
        { x: "31.32%", trofeeHoogte: "22%", bodem: "47.24%", naamX: "31.03%", naamY: "57.87%", naamGrootte: "1.98cqi", naam: "Hebreeën",      sleutel: "trofee_hebreeen",        basis: "hebreeen"        },
        { x: "68.1%",  trofeeHoogte: "22%", bodem: "47.13%", naamX: "68.1%",  naamY: "57.87%", naamGrootte: "1.98cqi", naam: "Jakobus",       sleutel: "trofee_jakobus",         basis: "jakobus"         },
        // Onderste rij (2)
        { x: "30.74%", trofeeHoogte: "22%", bodem: "11.56%", naamX: "30.6%", naamY: "94.87%", naamGrootte: "1.48cqi", naam: "Petrus & Judas", sleutel: "trofee_petrus_judas",    basis: "petrus-judas"    },
        { x: "67.37%", trofeeHoogte: "22%", bodem: "11.46%", naamX: "68.1%", naamY: "94.76%", naamGrootte: "1.60cqi", naam: "1-3 Johannes",   sleutel: "trofee_johannesbrieven", basis: "johannesbrieven" }
    ]
};

// --- Openbaring: ereplaats — verhoogd altaar met lichtinval (sfeer-klasse).
//     Lege niche toont de geschilderde sokkel; ruwe posities, fijn met afstel. ---
const openbaringVitrine = {
    achtergrond: "images/vitrine-openbaring.webp",
    placeholderTitel: "Openbaring",
    sfeer: "altaar",
    kleurViaFilter: true,
    trofeeBodem: "28%",
    naamMidden:  "89%",
    naamBreedte: "24%",
    naamHoogte:  "7%",
    nissen: [
        { x: "49.39%", trofeeHoogte: "44%", bodem: "23.21%", naamX: "49.63%", naamY: "89.87%", naamGrootte: "1.35cqi", naam: "Openbaring", sleutel: "trofee_openbaring", basis: "openbaring" }
    ]
};

// Leest een trofee-stand rechtstreeks uit localStorage op de gegeven sleutel.
// Onbekende/ontbrekende waarde -> "geen". Verandert niets aan de win-logica;
// gebruikt alleen dezelfde volgorde-lijst (trofeeVolgorde) ter validatie.
function leesTrofeeStand(sleutel) {
    if (demoNiveau) return demoNiveau;       // demo-modus: alles behaald tonen
    // De config levert de basissleutel (bv. "trofee_openbaring"); prefixen naar
    // het actieve profiel zodat de NT-kast dezelfde per-profiel-stand toont als
    // de rest van het spel.
    const stand = localStorage.getItem(profielSleutel(sleutel));
    return trofeeVolgorde.includes(stand) ? stand : "geen";
}

// Zet een achtergrondafbeelding op een schatkamer-element, met een nette
// terugval zolang het bestand nog niet bestaat: dan verschijnt het donkere
// huisstijl-paneel (.sk-placeholder in CSS) met de titel erin. Zodra de
// definitieve afbeelding in images/ wordt geplaatst, laadt hij vanzelf —
// zonder codewijziging (zie ook afbeeldingen-takenlijst.md).
function zetSchatkamerAchtergrond(el, pad, titel) {
    el.dataset.placeholderTitel = titel || "";
    el.classList.remove("sk-placeholder");
    el.style.backgroundImage = `url("${pad}")`;

    const proef = new Image();
    proef.onerror = () => {
        el.style.backgroundImage = "";           // terug naar de CSS-laag
        el.classList.add("sk-placeholder");
    };
    proef.src = pad;
}

// Vervangt een trofee-afbeelding waarvan het bestand (nog) niet bestaat door
// een generiek donker schaduwsilhouet (puur CSS, zie .sk-trofee-silhouet).
// Positie en hoogte worden overgenomen, zodat het silhouet exact in de nis
// staat waar straks de echte trofee komt.
function vervangDoorSilhouet(img) {
    const silhouet = document.createElement("div");
    silhouet.className = "sk-trofee-silhouet";
    silhouet.style.left = img.style.left;
    silhouet.style.height = img.style.height;
    if (img.style.bottom) silhouet.style.bottom = img.style.bottom;
    img.replaceWith(silhouet);
}

// Bouwt de inhoud van een vitrine-element volledig op uit een config-object.
// Per nis: stand uit localStorage -> "geen" = lege sokkel (trofee verbergen),
// brons/zilver/goud = het bijbehorende plaatje op de sokkel.
// Bij schaduwBijGeen toont "geen" een donker silhouet; bij kleurViaFilter
// wordt altijd de zilveren basis geladen en kleurt CSS de stand (zie de
// optionele velden in het commentaarblok hierboven).
// De vitrine die nu in beeld is — gebruikt door de afstel-export (TAAK B).
let actieveVitrineConfig = null;

function bouwVitrine(vitrineEl, config) {
    if (!vitrineEl) return;

    // Achtergrond (met placeholder-terugval) + gedeelde maten als inline
    // CSS-variabelen (per vitrine). De sfeer-klasse stuurt extra gloed aan.
    zetSchatkamerAchtergrond(vitrineEl, config.achtergrond, config.placeholderTitel || "");
    vitrineEl.classList.toggle("sk-sfeer-altaar", config.sfeer === "altaar");
    vitrineEl.style.setProperty("--trofee-bodem", config.trofeeBodem);
    vitrineEl.style.setProperty("--naam-midden",  config.naamMidden);
    vitrineEl.style.setProperty("--naam-breedte", config.naamBreedte);
    vitrineEl.style.setProperty("--naam-hoogte",  config.naamHoogte);
    vitrineEl.style.setProperty("--vitrine-verhouding", config.verhouding || "16 / 9");
    vitrineEl.classList.toggle("afstel", afstelModus);  // trofeeën sleepbaar in ?afstel=aan
    actieveVitrineConfig = config;               // welke vitrine de afstel-export exporteert

    const houder = vitrineEl.querySelector(".sk-nissen");
    if (!houder) return;
    houder.innerHTML = "";                       // schoon herbouwen bij elk openen

    config.nissen.forEach((nis, i) => {
        // In afstelmodus alle nissen als goud tonen (display-only, net als de
        // zaal) zodat je elke trofee kunt positioneren; de stand in localStorage
        // blijft ongemoeid.
        const niveau = afstelModus ? "goud" : leesTrofeeStand(nis.sleutel); // "geen"|"brons"|"zilver"|"goud"

        // Sokkel-trofee. Positie (left) en hoogte komen inline uit de config;
        // een optionele per-nis bodem maakt meerdere rijen mogelijk.
        const img = document.createElement("img");
        img.className = "sk-trofee";
        img.alt = "Trofee van " + nis.naam;
        img.style.left = nis.x;
        img.style.height = nis.trofeeHoogte;
        if (nis.bodem) img.style.bottom = nis.bodem;
        else if (afstelModus) img.style.bottom = config.trofeeBodem; // concreet startpunt voor verticaal slepen
        if (afstelModus) {
            img.dataset.afstelNaam = nis.naam;   // label in het afstel-paneel
            img.dataset.nisIndex = i;            // koppeling terug naar config.nissen[i]
        }

        if (niveau === "geen" && !config.schaduwBijGeen) {
            img.hidden = true;                   // lege sokkel uit de achtergrond blijft staan
        } else if (config.kleurViaFilter || niveau === "geen") {
            // Eén basisafbeelding; de stand (of het silhouet) komt uit CSS.
            img.src = `images/${nis.basis}-zilver.webp`;
            img.classList.add(niveau === "geen" ? "sk-schaduw" : niveau);
        } else {
            img.src = `images/${nis.basis}-${niveau}.webp`;
        }

        // Bestaat de afbeelding (nog) niet -> generiek schaduwsilhouet.
        if (!img.hidden) {
            img.addEventListener("error", () => vervangDoorSilhouet(img));
        }
        houder.appendChild(img);

        // Naamplaat. Horizontale positie en lettergrootte inline uit de config;
        // optionele per-nis naamY voor een tweede rij naamplaten.
        // Bij naamInAchtergrond staan de namen al in de achtergrondafbeelding
        // gebakken -> geen los label tekenen (anders dubbele namen).
        if (!config.naamInAchtergrond) {
            const naam = document.createElement("div");
            naam.className = "sk-naam";
            naam.textContent = nis.naam;
            naam.style.left = nis.naamX;
            naam.style.fontSize = nis.naamGrootte;
            if (nis.naamY) naam.style.top = nis.naamY;
            else if (afstelModus) naam.style.top = config.naamMidden; // concreet startpunt voor verticaal slepen
            if (afstelModus) {
                naam.dataset.afstelNaam = nis.naam;  // label in het afstel-paneel
                naam.dataset.nisIndex = i;           // koppeling terug naar config.nissen[i]
            }
            houder.appendChild(naam);
        }
    });
}

// =========================
// SCHATKAMER-ZALEN — de inzoombare overzichtszaal (nu: NT-vleugel)
// Eén zaal = één achtergrondafbeelding met klikbare zones (zelfde principe als
// de boek-zones op het startscherm). Elke zone koppelt een klikgebied aan een
// vitrine-config; de voortgang per zone wordt rechtstreeks uit de nissen van
// die vitrine gelezen. Een tweede vleugel (OT) is later puur een extra entry
// in schatkamerZalen — geen nieuwe logica.
//
// Vorm van een zaal: { naam, achtergrond, zones: [ { id, naam, vitrine,
//   klik: { left, top, width, height } (in % van de 16:9-zaal) } ] }
// De klikgebieden zijn uitgelijnd op de geschilderde architectuur van
// zaal-nt.png:
//   - Evangeliënkast links: 2x2 nissen (4).
//   - Paulusgalerij midden: twee rijen arcades, 7 boven en 6 onder (13).
//   - Algemene-brievenwand rechts: 4 rijen x 2 kolommen (8). LET OP: de
//     onderste twee nissen zitten op vloerniveau in de plint van de kast —
//     tel ze niet over het hoofd; daarom loopt deze zone door tot ~81%.
//   - Altaar centraal achterin (Openbaring), sokkel vooraan (Handelingen).
//
// kisten[] (optioneel): de vier schatkisten als decor in de zaal, met
// dezelfde lock/unlock-weergave als op het startscherm (schaduw-PNG voor
// brons/zilver/goud, filterklasse .vergrendeld voor de diamant). Per kist:
//   kist    : "brons" | "zilver" | "goud" | "diamant"
//   x       : horizontaal midden (%)
//   top     : bovenkant (%)
//   breedte : breedte (%) — verder weg in het perspectief = kleiner
//
// nisTrofeeen[] (optioneel, per zone): EXPERIMENT — kleine trofee-weergaven
// ín de geschilderde nissen van de kasten. Eén entry per nis, in dezelfde
// volgorde als vitrine.nissen (zelfde index = zelfde boek). Per nis:
//   x : horizontaal midden (%), top : bovenkant (%), hoogte : hoogte (%).
// Behaald = trofee zichtbaar met niveau-filter; niet behaald = nis blijft
// leeg/donker. Aan/uit via de vlag hieronder.
// =========================

// EXPERIMENT-VLAG: trofeeën in de geschilderde nissen van de zaal tonen.
// true  = zaal met mini-trofeeën in de nissen (plus de munten),
// false = alleen de voortgangsmunten, zoals voorheen.
// Zo kan de maker beide varianten naast elkaar vergelijken.
const ZAAL_NIS_TROFEEEN = true;

// =========================
// AFSTELMODUS — live trofeeposities slepen/bijschuiven (?afstel=aan)
// Alleen actief met ?afstel=aan in de URL. Dan worden alle trofeeën getoond
// en kun je ze met de muis slepen, met pijltjes bijschuiven en met +/-/scroll
// schalen. Wijzigingen worden meteen in localStorage bewaard; bouwZaal past die
// overrides toe — óók in de normale modus — zodat je het resultaat direct ziet.
// Met "Exporteer posities" krijg je de bijgewerkte config om in script.js te
// plakken (de browser kan zelf niet naar het bestand schrijven). Buiten
// afstelmodus is deze hele laag onzichtbaar en gebeurt er niets.
// =========================
const afstelModus = new URLSearchParams(window.location.search).get("afstel") === "aan";
const AFSTEL_OPSLAG = "afstel_zaalposities_v1";

function leesAfstelPosities() {
    try { return JSON.parse(localStorage.getItem(AFSTEL_OPSLAG)) || {}; }
    catch (e) { return {}; }
}
function schrijfAfstelPosities(map) {
    localStorage.setItem(AFSTEL_OPSLAG, JSON.stringify(map));
}
const schatkamerZalen = {
    nt: {
        naam: "Schatkamer — Nieuwe Testament",
        // Nieuwe correcte zaal (8/4/4 nissen). De oude staat als
        // images/zaal-nt-oud.png. Posities van zones/kisten/munten worden in
        // een aparte stap op deze nieuwe architectuur uitgelijnd.
        achtergrond: "images/schatkamer.webp",
        // Posities uitgelijnd op de geschilderde nissen van images/schatkamer.png
        // (x = horizontaal midden, top = bovenkant img, hoogte/breedte in % van
        // de 16:9-zaal). Per nis één trofee, voet op de nisbodem.
        zones: [
            { id: "openbaring",      naam: "Openbaring",       vitrine: openbaringVitrine,      klik: { left: "43%",   top: "10%", width: "14%",   height: "20%" },
              // Grote ere-nis bovenin, onder het roosvenster.
              nisTrofeeen: [
                  { x: "50%", top: "12%", hoogte: "13%" }
              ] },
            { id: "evangelien",      naam: "Evangeliën",       vitrine: evangelienVitrine,      klik: { left: "2.5%",  top: "28%", width: "16%",   height: "40%" },
              // Linkerkast 2x2: [boven-links, boven-rechts, onder-links, onder-rechts]
              nisTrofeeen: [
                  { x: "6.82%",  top: "38.64%", hoogte: "14%" },
                  { x: "13.81%", top: "38.42%", hoogte: "14%" },
                  { x: "6.76%",  top: "58.58%", hoogte: "14%" },
                  { x: "13.63%", top: "58.14%", hoogte: "14%" }
              ] },
            { id: "algemenebrieven", naam: "Algemene brieven", vitrine: algemeneBrievenVitrine, klik: { left: "81.5%", top: "28%", width: "16%",   height: "40%" },
              // Rechterkast 2x2.
              nisTrofeeen: [
                  { x: "86.01%", top: "38.75%", hoogte: "13.6%" },
                  { x: "93.24%", top: "38.31%", hoogte: "14%" },
                  { x: "86.13%", top: "59.13%", hoogte: "12.8%" },
                  { x: "93.06%", top: "58.57%", hoogte: "14.2%" }
              ] },
            { id: "paulusbrieven",   naam: "Paulusbrieven",    vitrine: paulusbrievenVitrine,   klik: { left: "29%",   top: "36%", width: "42%",   height: "30%" },
              klikMarge: { zij: 1.5 },
              // Middenwand 2x4 (bovenste rij 4, onderste rij 4).
              nisTrofeeen: [
                  { x: "36.78%", top: "45.33%", hoogte: "10.2%" },
                  { x: "45.49%", top: "45%",    hoogte: "10.6%" },
                  { x: "54.32%", top: "43.59%", hoogte: "12%" },
                  { x: "63.16%", top: "46.09%", hoogte: "9.4%" },
                  { x: "36.77%", top: "59.75%", hoogte: "9.5%" },
                  { x: "45.37%", top: "59.64%", hoogte: "9.7%" },
                  { x: "54.63%", top: "60.41%", hoogte: "8.9%" },
                  { x: "63.04%", top: "60.07%", hoogte: "9.3%" }
              ] },
            { id: "handelingen",     naam: "Handelingen",      vitrine: handelingenVitrine,     klik: { left: "44%",   top: "29%", width: "12%",   height: "12%" },
              // Kleinere ere-nis boven de Paulus-galerij.
              nisTrofeeen: [
                  { x: "49.94%", top: "31.92%", hoogte: "7.6%" }
              ] }
        ],
        kisten: [
            // Drie niveaukisten op de drie ronde plateaus vooraan (voet op het
            // plateau-oppervlak; middelste plateau ligt iets lager/dichterbij).
            { kist: "brons",   x: "31.08%", top: "77.44%", breedte: "8%" },
            { kist: "zilver",  x: "49.81%", top: "77.39%", breedte: "8%" },
            { kist: "goud",    x: "68.36%", top: "77.44%", breedte: "8%" },
            // Diamanten Verborgen Schat op het verhoogde ronde plateau centraal
            // erachter; klein genoeg om de onderste Paulus-nissen niet te raken.
            { kist: "diamant", x: "49.82%", top: "66.33%", breedte: "6%" }
        ]
    }
};

// Duur van de in-/uitzoom-overgang; gelijk aan de transities in style.css.
const ZOOM_MS = 300;

// Berekent het klikvak van een zone uit de bounding box van zijn trofeenissen,
// zodat het klikgebied altijd op de (al fijngestelde) nissen ligt — één bron van
// waarheid. Optioneel verfijnt zone.klikMarge { top, onder, zij } (in %) de rand.
function berekenKlikvak(zone) {
    const nissen = zone.nisTrofeeen || [];
    if (!nissen.length) return zone.klik;            // terugval op handmatige klik
    const num = (v) => parseFloat(v);                 // "12.5%" -> 12.5
    // Halve trofeebreedte schatten uit de hoogte (trofee ~0,65x zo breed als hoog,
    // omgerekend van een 16:9-zaal naar %-eenheden van de breedte).
    const halveBreedte = (h) => (num(h) * 0.65 * (1080 / 1920)) / 2;

    let links = Infinity, rechts = -Infinity, boven = Infinity, onder = -Infinity;
    nissen.forEach((n) => {
        const cx = num(n.x), top = num(n.top), hb = halveBreedte(n.hoogte);
        links  = Math.min(links,  cx - hb);
        rechts = Math.max(rechts, cx + hb);
        boven  = Math.min(boven,  top);
        onder  = Math.max(onder,  top + num(n.hoogte));
    });
    const m = zone.klikMarge || {};
    const mTop = m.top ?? 3, mOnder = m.onder ?? 2, mZij = m.zij ?? 2.5;
    return {
        left:   `${(links  - mZij).toFixed(1)}%`,
        top:    `${(boven  - mTop).toFixed(1)}%`,
        width:  `${(rechts - links + 2 * mZij).toFixed(1)}%`,
        height: `${(onder  - boven + mTop + mOnder).toFixed(1)}%`,
    };
}

// Bouwt de overzichtszaal op: achtergrond (met placeholder-terugval) + per
// zone een klikknop met naam, voortgangsmunten (één munt per boek, gekleurd
// naar de stand) en een telling "behaald/totaal".
function bouwZaal(zaalEl, zaal) {
    if (!zaalEl) return;

    // Opgeslagen afstel-posities (trofeeën én kisten) overrulen de config,
    // ook in de normale modus. Eén keer lezen voor beide lussen hieronder.
    const afstelPos = leesAfstelPosities();

    zetSchatkamerAchtergrond(zaalEl, zaal.achtergrond, zaal.naam);

    // Schatkisten als decor (onder de zones in de DOM, dus de klikgebieden
    // blijven gewoon bovenop werken). Zelfde lock/unlock-weergave als het
    // startscherm: brons/zilver/goud wisselen schaduw-/volle PNG op basis van
    // kist_<key>, de diamant krijgt .vergrendeld zolang niet alle drie de
    // kisten verdiend zijn (zelfde regel als werkVerborgenSchatBij). In
    // afstelmodus worden ze altijd onthuld getoond zodat je ze kunt plaatsen.
    const kistAfstelNaam = { brons: "Bronzen kist", zilver: "Zilveren kist", goud: "Gouden kist", diamant: "Verborgen Schat" };
    const kistenHouder = zaalEl.querySelector(".sk-kisten");
    if (kistenHouder) {
        kistenHouder.innerHTML = "";
        (zaal.kisten || []).forEach((k) => {
            const sleutel = `kist:${k.kist}`;
            const pos = afstelPos[sleutel] || k;     // override of config

            const img = document.createElement("img");
            img.className = "zaal-kist";
            img.style.left  = pos.x;
            img.style.top   = pos.top;
            img.style.width = pos.breedte;
            img.dataset.afstelKey = sleutel;         // "kist:<naam>"
            img.dataset.afstelNaam = kistAfstelNaam[k.kist] || k.kist;

            if (k.kist === "diamant") {
                img.src = "images/kist-diamant.webp";
                img.alt = "Verborgen diamanten schatkist";
                // In de zaal is de diamant niet klikbaar; hij toont alleen of
                // de Verborgen Schat al ontdekt is. Donker tot 10/10.
                const ontdekt = afstelModus || isVerborgenSchatOntgrendeld();
                img.classList.toggle("vergrendeld", !ontdekt);
            } else {
                const status = afstelModus ? "verdiend" : getKistStatus(k.kist);
                img.src = kistAfbeeldingen[k.kist][status];
                img.alt = { brons: "Bronzen schatkist", zilver: "Zilveren schatkist", goud: "Gouden schatkist" }[k.kist];
            }
            kistenHouder.appendChild(img);
        });
    }

    // EXPERIMENT (vlag ZAAL_NIS_TROFEEEN): mini-trofeeën in de geschilderde
    // nissen van de kasten. Behaald = trofee met niveau-filter; niet behaald
    // = niets tonen, de geschilderde nis blijft leeg/donker. Boeken zonder
    // eigen afbeelding vallen terug op een evangelisten-trofee als stand-in.
    const nisHouder = zaalEl.querySelector(".sk-nis-trofeeen");
    if (nisHouder) {
        nisHouder.innerHTML = "";
        if (ZAAL_NIS_TROFEEEN) {
            zaal.zones.forEach((zone) => {
                (zone.nisTrofeeen || []).forEach((nis, i) => {
                    const vitrineNis = zone.vitrine.nissen[i];
                    if (!vitrineNis) return;

                    // In afstelmodus alle trofeeën tonen (zoals demo=goud) zodat
                    // je alles tegelijk kunt plaatsen; anders alleen de behaalde.
                    const stand = afstelModus ? "goud" : leesTrofeeStand(vitrineNis.sleutel);
                    if (stand === "geen") return;        // nis blijft leeg

                    // Opgeslagen afstel-positie overrulet de config (ook normaal).
                    const sleutel = `${zone.id}:${i}`;
                    const pos = afstelPos[sleutel] || nis;

                    const img = document.createElement("img");
                    img.className = `zaal-nis-trofee ${stand}`;
                    img.alt = "Trofee van " + vitrineNis.naam;
                    img.style.left   = pos.x;
                    img.style.top    = pos.top;
                    img.style.height = pos.hoogte;
                    img.src = `images/${vitrineNis.basis}-zilver.webp`;
                    img.dataset.afstelKey = sleutel;       // "zoneId:index"
                    img.dataset.afstelNaam = vitrineNis.naam;

                    // Eigen kunst ontbreekt nog -> evangelisten-trofee als
                    // tijdelijke stand-in (één keer; daarna opgeven).
                    img.addEventListener("error", () => {
                        if (img.dataset.standin) { img.remove(); return; }
                        img.dataset.standin = "1";
                        img.src = `images/${alleBoekKeys[i % alleBoekKeys.length]}-zilver.webp`;
                    });

                    nisHouder.appendChild(img);
                });
            });
        }
    }

    const houder = zaalEl.querySelector(".sk-zones");
    if (!houder) return;
    houder.innerHTML = "";                       // schoon herbouwen bij elk openen

    const toonZones = new URLSearchParams(location.search).get("zones") === "toon";
    zaal.zones.forEach((zone) => {
        const standen = zone.vitrine.nissen.map((nis) => leesTrofeeStand(nis.sleutel));
        const behaald = standen.filter((stand) => stand !== "geen").length;
        const vak = berekenKlikvak(zone);             // <-- afgeleid van de trofeeën

        const knop = document.createElement("button");
        knop.type = "button";
        knop.className = "zaal-zone";
        knop.style.left   = vak.left;
        knop.style.top    = vak.top;
        knop.style.width  = vak.width;
        knop.style.height = vak.height;
        if (toonZones) {                              // debug: maak het vak zichtbaar
            knop.style.background = "rgba(0,200,255,0.22)";
            knop.style.outline = "2px solid #00c8ff";
        }
        knop.setAttribute("aria-label",
            `${zone.naam}: ${behaald} van ${standen.length} trofeeën behaald`);
        knop.addEventListener("click", () => zoomNaarZone(zone));

        // De overzichtszaal toont alleen de trofeeën in hun nissen; de zone is
        // hier puur een onzichtbaar klikgebied om in te zoomen. Naam, munten en
        // telling verhuizen naar het zoom-/detailscherm.
        houder.appendChild(knop);
    });
}

// Afstel-UI: slepen, pijltjes-bijschuiven, schalen, opslaan en exporteren.
// Wordt alleen aangeroepen in afstelmodus. De handlers worden via delegatie op
// de (blijvende) zaal-container gezet, zodat ze ook na een herbouw van de
// trofeeën blijven werken; de eenmalige setup draait dankzij een vlag één keer.
function initAfstel(zaalEl) {
    if (!zaalEl) return;
    zaalEl.classList.add("afstel");               // CSS: klikzones uit, trofeeën pakbaar
    if (zaalEl.dataset.afstelKlaar) return;
    zaalEl.dataset.afstelKlaar = "1";

    const overrides = leesAfstelPosities();
    let sel = null;
    const SCHAAL_STAP = 0.2;                       // %-stap voor schalen (+/-/scroll)
    const AFSTEL_KIES = ".zaal-nis-trofee, .zaal-kist";  // selecteerbare elementen

    // Vitrine-afstel (parallel aan de zaal; ander scherm, eigen positiemodel).
    const vitrineEl = document.querySelector("#schatkamer-scherm .schatkamer-vitrine");
    const schermEl  = document.getElementById("schatkamer-scherm");
    const vitrineOpen = () => !!schermEl && schermEl.style.display !== "none";
    let vitSel = null;                            // geselecteerde vitrine-trofee
    let labelSel = null;                          // geselecteerd vitrine-naamlabel

    // Scherm-2-afstel (NT-boeken): aparte overlay, eigen positiemodel.
    const nt2El = document.getElementById("nt-scherm-2");
    const nt2Houder = document.getElementById("nt2-boeken");
    const nt2Zichtbaar = () => !!nt2El && nt2El.classList.contains("zichtbaar");
    if (nt2El) nt2El.classList.add("afstel");     // CSS: lagen pakbaar op scherm 2
    let boekSel = null;                           // geselecteerde scherm-2-laag

    // Kast-afstel (scherm-2-prijzenkast): eigen container/positiemodel.
    const nt2KastEl = document.getElementById("nt2-kast");
    if (nt2KastEl) nt2KastEl.classList.add("afstel");  // CSS: kast-trofeeën pakbaar
    let kastSel = null;                           // geselecteerde kast-trofee

    // Trofeeën schalen via hun hoogte, kisten via hun breedte.
    const isKist   = (img) => img.classList.contains("zaal-kist");
    const maatProp = (img) => isKist(img) ? "width" : "height";

    // --- bedieningspaneel ---
    const paneel = document.createElement("div");
    paneel.id = "afstel-paneel";
    paneel.innerHTML =
        '<strong>Afstelmodus</strong>' +
        '<div id="afstel-info">Klik een trofee of kist om te selecteren.</div>' +
        '<div class="afstel-hint">Slepen = verplaatsen &middot; pijltjes = 0,1% ' +
        '(Shift = 1%) &middot; + / &minus; of scroll = grootte</div>' +
        '<div class="afstel-knoppen">' +
        '<button type="button" id="afstel-export">Exporteer posities</button>' +
        '<button type="button" id="afstel-reset">Reset</button></div>' +
        '<textarea id="afstel-uitvoer" readonly style="display:none"></textarea>';
    document.body.appendChild(paneel);
    const infoEl = paneel.querySelector("#afstel-info");
    const uitvoerEl = paneel.querySelector("#afstel-uitvoer");

    // De klikzones staan in afstelmodus uit (zodat je de zaal-trofeeën kunt
    // pakken), dus knoppen om een vitrine te openen en daar de trofeeën af te
    // stellen. "Terug" in de vitrine brengt je weer in de zaal.
    const vitrineKnoppen = document.createElement("div");
    vitrineKnoppen.className = "afstel-vitrines";
    vitrineKnoppen.innerHTML = '<div class="afstel-hint">Open vitrine om af te stellen:</div>';
    schatkamerZalen.nt.zones.forEach((zone) => {
        if (!zone.vitrine) return;
        const knop = document.createElement("button");
        knop.type = "button";
        knop.textContent = zone.naam;
        knop.addEventListener("click", () => openVitrineScherm(zone.vitrine));
        vitrineKnoppen.appendChild(knop);
    });
    // Knop om scherm 2 (de NT-boeken) af te stellen: verlaat de Schatkamer en
    // toon scherm 2.
    const nt2Knop = document.createElement("button");
    nt2Knop.type = "button";
    nt2Knop.textContent = "NT-boeken (scherm 2)";
    nt2Knop.addEventListener("click", () => {
        ["zaal-scherm", "schatkamer-scherm"].forEach((id) => {
            const el = document.getElementById(id);
            if (el) el.style.display = "none";
        });
        huidigNtScherm = 2;
        if (nt2El) { nt2El.classList.add("zichtbaar"); nt2El.setAttribute("aria-hidden", "false"); }
    });
    vitrineKnoppen.appendChild(nt2Knop);
    // Knop om de scherm-2-kast af te stellen: zelfde navigatie als NT-boeken
    // (de kast zit op scherm 2). Wissel tussen de panelen met de kast-pijltjes.
    const kastKnop = document.createElement("button");
    kastKnop.type = "button";
    kastKnop.textContent = "Kast (scherm 2)";
    kastKnop.addEventListener("click", () => {
        ["zaal-scherm", "schatkamer-scherm"].forEach((id) => {
            const el = document.getElementById(id);
            if (el) el.style.display = "none";
        });
        huidigNtScherm = 2;
        if (nt2El) { nt2El.classList.add("zichtbaar"); nt2El.setAttribute("aria-hidden", "false"); }
    });
    vitrineKnoppen.appendChild(kastKnop);

    // Knop om de fakkelgloeden op het startscherm af te stellen: verberg de
    // Schatkamer-/scherm-2-overlays zodat het startscherm (met de gloeden)
    // tevoorschijn komt. De gloed-besturing zit in initFakkelAfstel; die wordt
    // pas actief als het startscherm zichtbaar is.
    const fakkelKnop = document.createElement("button");
    fakkelKnop.type = "button";
    fakkelKnop.textContent = "Startscherm (fakkels)";
    fakkelKnop.addEventListener("click", () => {
        ["zaal-scherm", "schatkamer-scherm"].forEach((id) => {
            const el = document.getElementById(id);
            if (el) el.style.display = "none";
        });
        if (nt2El) { nt2El.classList.remove("zichtbaar"); nt2El.setAttribute("aria-hidden", "true"); }
        huidigNtScherm = 1;
        // Lopende selecties loslaten, zodat de pijltjes niet ook een nu
        // verborgen trofee/kist verschuiven.
        deselecteerAlles();
        infoEl.innerHTML = "Startscherm — klik een <b>fakkelgloed</b> om te selecteren en versleep 'm.";
    });
    vitrineKnoppen.appendChild(fakkelKnop);

    paneel.appendChild(vitrineKnoppen);

    // Laat alle afstel-selecties (zaal, vitrine, label, scherm-2, kast) los.
    function deselecteerAlles() {
        [sel, vitSel, labelSel, boekSel, kastSel].forEach((s) => {
            if (s) s.classList.remove("afstel-geselecteerd");
        });
        sel = vitSel = labelSel = boekSel = kastSel = null;
    }

    function toonInfo() {
        if (!sel) { infoEl.textContent = "Klik een trofee of kist om te selecteren."; return; }
        const k = isKist(sel);
        infoEl.innerHTML = "<b>" + sel.dataset.afstelNaam + "</b><br>x: " +
            parseFloat(sel.style.left).toFixed(1) + "% &middot; y: " +
            parseFloat(sel.style.top).toFixed(1) + "% &middot; " +
            (k ? "b" : "h") + ": " + parseFloat(sel.style[maatProp(sel)]).toFixed(1) + "%";
    }
    function bewaar(img) {
        overrides[img.dataset.afstelKey] = isKist(img)
            ? { x: img.style.left, top: img.style.top, breedte: img.style.width }
            : { x: img.style.left, top: img.style.top, hoogte: img.style.height };
        schrijfAfstelPosities(overrides);
    }
    function selecteer(img) {
        if (vitSel) { vitSel.classList.remove("afstel-geselecteerd"); vitSel = null; }     // vitrine-trofee loslaten
        if (labelSel) { labelSel.classList.remove("afstel-geselecteerd"); labelSel = null; } // vitrine-label loslaten
        if (boekSel) { boekSel.classList.remove("afstel-geselecteerd"); boekSel = null; }   // scherm-2-laag loslaten
        if (kastSel) { kastSel.classList.remove("afstel-geselecteerd"); kastSel = null; }   // kast-trofee loslaten
        if (sel) sel.classList.remove("afstel-geselecteerd");
        sel = img;
        if (sel) sel.classList.add("afstel-geselecteerd");
        toonInfo();
    }

    // --- slepen (delegatie op de zaal) ---
    zaalEl.addEventListener("pointerdown", (e) => {
        const img = e.target.closest(AFSTEL_KIES);
        if (!img) { selecteer(null); return; }
        e.preventDefault();
        selecteer(img);
        const r = zaalEl.getBoundingClientRect();
        const startX = parseFloat(img.style.left), startY = parseFloat(img.style.top);
        const muisX = e.clientX, muisY = e.clientY;
        let gesleept = false;
        function beweeg(ev) {
            gesleept = true;
            const dx = (ev.clientX - muisX) / r.width * 100;
            const dy = (ev.clientY - muisY) / r.height * 100;
            img.style.left = (startX + dx).toFixed(2) + "%";
            img.style.top  = (startY + dy).toFixed(2) + "%";
            toonInfo();
        }
        function los() {
            document.removeEventListener("pointermove", beweeg);
            document.removeEventListener("pointerup", los);
            if (gesleept) bewaar(img);
        }
        document.addEventListener("pointermove", beweeg);
        document.addEventListener("pointerup", los);
    });

    // --- scrollwiel = grootte (trofee: hoogte, kist: breedte) ---
    zaalEl.addEventListener("wheel", (e) => {
        const img = e.target.closest(AFSTEL_KIES);
        if (!img) return;
        e.preventDefault();
        selecteer(img);
        const prop = maatProp(img);
        const v = Math.max(1, parseFloat(img.style[prop]) + (e.deltaY < 0 ? SCHAAL_STAP : -SCHAAL_STAP));
        img.style[prop] = v.toFixed(2) + "%";
        bewaar(img); toonInfo();
    }, { passive: false });

    // --- toetsenbord: pijltjes verplaatsen, +/- schalen ---
    // Ligt de vitrine erbovenop, dan neemt de vitrine-keydown (hieronder) de
    // toetsen over; de zaal blijft verder exact hetzelfde werken.
    document.addEventListener("keydown", (e) => {
        if (!sel || !zaalEl.classList.contains("afstel") || vitrineOpen() || nt2Zichtbaar()) return;
        const stap = e.shiftKey ? 1 : 0.1;
        const prop = maatProp(sel);
        let raak = true;
        const x = parseFloat(sel.style.left), y = parseFloat(sel.style.top), maat = parseFloat(sel.style[prop]);
        if (e.key === "ArrowLeft")       sel.style.left = (x - stap).toFixed(2) + "%";
        else if (e.key === "ArrowRight") sel.style.left = (x + stap).toFixed(2) + "%";
        else if (e.key === "ArrowUp")    sel.style.top  = (y - stap).toFixed(2) + "%";
        else if (e.key === "ArrowDown")  sel.style.top  = (y + stap).toFixed(2) + "%";
        else if (e.key === "+" || e.key === "=") sel.style[prop] = (maat + SCHAAL_STAP).toFixed(2) + "%";
        else if (e.key === "-" || e.key === "_") sel.style[prop] = Math.max(1, maat - SCHAAL_STAP).toFixed(2) + "%";
        else raak = false;
        if (raak) { e.preventDefault(); bewaar(sel); toonInfo(); }
    });

    // ===== Vitrine-trofeeën: zelfde afstelmodus, eigen positiemodel =====
    // x = links (nis.x), verticaal = bottom (nis.bodem), grootte = height
    // (nis.trofeeHoogte). We schrijven rechtstreeks naar het actieve config-
    // object; de zaal-afstel hierboven blijft volledig ongemoeid.
    function vitNis() {
        if (!vitSel || !actieveVitrineConfig) return null;
        return actieveVitrineConfig.nissen[+vitSel.dataset.nisIndex] || null;
    }
    function vitInfo() {
        if (!vitSel) return;
        infoEl.innerHTML = "<b>" + vitSel.dataset.afstelNaam + "</b> (vitrine)<br>x: " +
            parseFloat(vitSel.style.left).toFixed(1) + "% &middot; bodem: " +
            parseFloat(vitSel.style.bottom).toFixed(1) + "% &middot; h: " +
            parseFloat(vitSel.style.height).toFixed(1) + "%";
    }
    function vitBewaar() {                         // inline -> config (voor de export)
        const n = vitNis(); if (!n) return;
        n.x = vitSel.style.left;
        n.bodem = vitSel.style.bottom;
        n.trofeeHoogte = vitSel.style.height;
    }
    function vitSelecteer(img) {
        if (sel) { sel.classList.remove("afstel-geselecteerd"); sel = null; } // zaal-selectie loslaten
        if (labelSel) { labelSel.classList.remove("afstel-geselecteerd"); labelSel = null; } // label-selectie loslaten
        if (boekSel) { boekSel.classList.remove("afstel-geselecteerd"); boekSel = null; } // scherm-2-laag loslaten
        if (kastSel) { kastSel.classList.remove("afstel-geselecteerd"); kastSel = null; } // kast-trofee loslaten
        if (vitSel) vitSel.classList.remove("afstel-geselecteerd");
        vitSel = img;
        if (vitSel) vitSel.classList.add("afstel-geselecteerd");
        vitInfo();
    }

    if (vitrineEl) {
        // --- slepen (delegatie op de vitrine) ---
        vitrineEl.addEventListener("pointerdown", (e) => {
            const img = e.target.closest(".sk-trofee");
            if (!img) { vitSelecteer(null); return; }
            e.preventDefault();
            vitSelecteer(img);
            const r = vitrineEl.getBoundingClientRect();
            const startX = parseFloat(img.style.left);
            const startB = parseFloat(img.style.bottom);
            const muisX = e.clientX, muisY = e.clientY;
            let gesleept = false;
            function beweeg(ev) {
                gesleept = true;
                const dx = (ev.clientX - muisX) / r.width * 100;
                const dy = (ev.clientY - muisY) / r.height * 100;
                img.style.left   = (startX + dx).toFixed(2) + "%";
                img.style.bottom = (startB - dy).toFixed(2) + "%";   // omlaag slepen = bottom kleiner
                vitInfo();
            }
            function los() {
                document.removeEventListener("pointermove", beweeg);
                document.removeEventListener("pointerup", los);
                if (gesleept) vitBewaar();
            }
            document.addEventListener("pointermove", beweeg);
            document.addEventListener("pointerup", los);
        });

        // --- scrollwiel = grootte (trofeeHoogte) ---
        vitrineEl.addEventListener("wheel", (e) => {
            const img = e.target.closest(".sk-trofee");
            if (!img) return;
            e.preventDefault();
            vitSelecteer(img);
            const v = Math.max(1, parseFloat(img.style.height) + (e.deltaY < 0 ? SCHAAL_STAP : -SCHAAL_STAP));
            img.style.height = v.toFixed(2) + "%";
            vitBewaar(); vitInfo();
        }, { passive: false });
    }

    // --- toetsenbord voor de vitrine (alleen als de vitrine bovenop ligt) ---
    document.addEventListener("keydown", (e) => {
        if (!vitSel || !vitrineOpen()) return;
        const stap = e.shiftKey ? 1 : 0.1;
        let raak = true;
        const x = parseFloat(vitSel.style.left), b = parseFloat(vitSel.style.bottom), h = parseFloat(vitSel.style.height);
        if (e.key === "ArrowLeft")        vitSel.style.left   = (x - stap).toFixed(2) + "%";
        else if (e.key === "ArrowRight")  vitSel.style.left   = (x + stap).toFixed(2) + "%";
        else if (e.key === "ArrowUp")     vitSel.style.bottom = (b + stap).toFixed(2) + "%";  // omhoog
        else if (e.key === "ArrowDown")   vitSel.style.bottom = (b - stap).toFixed(2) + "%";  // omlaag
        else if (e.key === "+" || e.key === "=") vitSel.style.height = (h + SCHAAL_STAP).toFixed(2) + "%";
        else if (e.key === "-" || e.key === "_") vitSel.style.height = Math.max(1, h - SCHAAL_STAP).toFixed(2) + "%";
        else raak = false;
        if (raak) { e.preventDefault(); vitBewaar(); vitInfo(); }
    });

    // ===== Vitrine-labels (.sk-naam): zelfde afstelmodus, eigen positiemodel =====
    // naamX = links (style.left), naamY = verticaal (style.top), grootte =
    // fontSize. Schrijft rechtstreeks naar het config-object; het trofee-spoor
    // hierboven en de zaal-afstel blijven volledig ongemoeid. Dit spoor reageert
    // alleen op echte label-treffers (closest('.sk-naam')), dus het zit het
    // trofee-spoor (closest('.sk-trofee')) niet in de weg.
    const FONT_STAP = 1;                            // px-stap voor lettergrootte
    function labelNis() {
        if (!labelSel || !actieveVitrineConfig) return null;
        return actieveVitrineConfig.nissen[+labelSel.dataset.nisIndex] || null;
    }
    function labelFontPx() {                        // huidige grootte in px (clamp -> computed)
        return parseFloat(labelSel.style.fontSize) ||
               parseFloat(getComputedStyle(labelSel).fontSize) || 12;
    }
    function labelInfo() {
        if (!labelSel) return;
        infoEl.innerHTML = "<b>" + labelSel.dataset.afstelNaam + "</b> (label)<br>naamX: " +
            parseFloat(labelSel.style.left).toFixed(1) + "% &middot; naamY: " +
            parseFloat(labelSel.style.top).toFixed(1) + "% &middot; grootte: " +
            labelSel.style.fontSize;
    }
    function labelBewaar() {                        // inline -> config (voor de export)
        const n = labelNis(); if (!n) return;
        n.naamX = labelSel.style.left;
        n.naamY = labelSel.style.top;
        n.naamGrootte = labelSel.style.fontSize;   // clamp blijft tot je echt schaalt (dan px)
    }
    function labelSelecteer(div) {
        if (sel) { sel.classList.remove("afstel-geselecteerd"); sel = null; }           // zaal loslaten
        if (vitSel) { vitSel.classList.remove("afstel-geselecteerd"); vitSel = null; }   // trofee loslaten
        if (boekSel) { boekSel.classList.remove("afstel-geselecteerd"); boekSel = null; } // scherm-2-laag loslaten
        if (kastSel) { kastSel.classList.remove("afstel-geselecteerd"); kastSel = null; } // kast-trofee loslaten
        if (labelSel) labelSel.classList.remove("afstel-geselecteerd");
        labelSel = div;
        if (labelSel) labelSel.classList.add("afstel-geselecteerd");
        labelInfo();
    }

    if (vitrineEl) {
        // --- slepen (delegatie op de vitrine; alleen labels) ---
        vitrineEl.addEventListener("pointerdown", (e) => {
            const div = e.target.closest(".sk-naam");
            if (!div) return;                      // geen label -> trofee-spoor handelt het af
            e.preventDefault();
            labelSelecteer(div);
            const r = vitrineEl.getBoundingClientRect();
            const startX = parseFloat(div.style.left);
            const startY = parseFloat(div.style.top);
            const muisX = e.clientX, muisY = e.clientY;
            let gesleept = false;
            function beweeg(ev) {
                gesleept = true;
                const dx = (ev.clientX - muisX) / r.width * 100;
                const dy = (ev.clientY - muisY) / r.height * 100;
                div.style.left = (startX + dx).toFixed(2) + "%";
                div.style.top  = (startY + dy).toFixed(2) + "%";   // omlaag slepen = top groter
                labelInfo();
            }
            function los() {
                document.removeEventListener("pointermove", beweeg);
                document.removeEventListener("pointerup", los);
                if (gesleept) labelBewaar();
            }
            document.addEventListener("pointermove", beweeg);
            document.addEventListener("pointerup", los);
        });

        // --- scrollwiel = lettergrootte (naamGrootte, in px) ---
        vitrineEl.addEventListener("wheel", (e) => {
            const div = e.target.closest(".sk-naam");
            if (!div) return;
            e.preventDefault();
            labelSelecteer(div);
            const v = Math.max(1, labelFontPx() + (e.deltaY < 0 ? FONT_STAP : -FONT_STAP));
            div.style.fontSize = v.toFixed(1) + "px";
            labelBewaar(); labelInfo();
        }, { passive: false });
    }

    // --- toetsenbord voor labels (alleen als de vitrine bovenop ligt) ---
    document.addEventListener("keydown", (e) => {
        if (!labelSel || !vitrineOpen()) return;
        const stap = e.shiftKey ? 1 : 0.1;
        let raak = true;
        const x = parseFloat(labelSel.style.left), y = parseFloat(labelSel.style.top);
        if (e.key === "ArrowLeft")        labelSel.style.left = (x - stap).toFixed(2) + "%";
        else if (e.key === "ArrowRight")  labelSel.style.left = (x + stap).toFixed(2) + "%";
        else if (e.key === "ArrowUp")     labelSel.style.top  = (y - stap).toFixed(2) + "%";  // omhoog
        else if (e.key === "ArrowDown")   labelSel.style.top  = (y + stap).toFixed(2) + "%";  // omlaag
        else if (e.key === "+" || e.key === "=") labelSel.style.fontSize = (labelFontPx() + FONT_STAP).toFixed(1) + "px";
        else if (e.key === "-" || e.key === "_") labelSel.style.fontSize = Math.max(1, labelFontPx() - FONT_STAP).toFixed(1) + "px";
        else raak = false;
        if (raak) { e.preventDefault(); labelBewaar(); labelInfo(); }
    });

    // ===== Scherm-2 NT-boeken: zelfde afstelmodus, x én bodem per laag =====
    // Horizontaal én verticaal slepen/nudgen verschuift alleen de geselecteerde
    // laag (eigen x + bodem), zodat je het boek los van het plateau kunt
    // centreren. Schalen: het boek per boek (hoogte); plateau/bord/naam delen
    // hun maat over alle boeken. Schrijft rechtstreeks naar ntScherm2.
    const FONT_STAP_NT2 = 1;                        // px-stap voor de naam
    function nt2Laag(el) {
        if (el.classList.contains("nt2-plateau")) return { klasse: "nt2-plateau", xVeld: "plateauX", bodemVeld: "plateauBodem", prop: "width",    gedeeld: true,  sizeVeld: "plateauBreedte" };
        if (el.classList.contains("nt2-boek"))    return { klasse: "nt2-boek",    xVeld: "boekX",    bodemVeld: "boekBodem",    prop: "height",   gedeeld: true,  sizeVeld: "boekHoogte" };
        if (el.classList.contains("nt2-bord"))    return { klasse: "nt2-bord",    xVeld: "bordX",    bodemVeld: "bordBodem",    prop: "width",    gedeeld: true,  sizeVeld: "bordBreedte" };
        return { klasse: "nt2-naam", xVeld: "naamX", bodemVeld: "naamBodem", prop: "fontSize", gedeeld: true, sizeVeld: "naamGrootte" };
    }
    function nt2FontPx(el) {
        return parseFloat(el.style.fontSize) || parseFloat(getComputedStyle(el).fontSize) || 12;
    }
    function nt2ZetSize(el, info, waarde) {
        if (info.gedeeld) nt2Houder.querySelectorAll("." + info.klasse).forEach((s) => s.style[info.prop] = waarde);
        else el.style[info.prop] = waarde;
    }
    function boekInfo() {
        if (!boekSel) return;
        const info = nt2Laag(boekSel);
        const maat = info.prop === "fontSize"
            ? "grootte: " + boekSel.style.fontSize
            : (info.prop === "height" ? "h: " : "b: ") + parseFloat(boekSel.style[info.prop]).toFixed(1) + "%";
        infoEl.innerHTML = "<b>" + boekSel.dataset.afstelNaam + "</b> (scherm 2)<br>x: " +
            parseFloat(boekSel.style.left).toFixed(1) + "% &middot; bodem: " +
            parseFloat(boekSel.style.bottom).toFixed(1) + "% &middot; " + maat;
    }
    function boekBewaar(el) {                        // inline -> config (voor de export)
        const b = ntScherm2.boeken[+el.dataset.boekIndex]; if (!b) return;
        const info = nt2Laag(el);
        b[info.xVeld] = el.style.left;              // per-laag x
        b[info.bodemVeld] = el.style.bottom;        // per-laag bodem
        if (info.gedeeld) ntScherm2[info.sizeVeld] = el.style[info.prop]; // gedeelde maat
        else b[info.sizeVeld] = el.style[info.prop];                      // boekhoogte per boek
    }
    function boekSelecteer(el) {
        if (sel) { sel.classList.remove("afstel-geselecteerd"); sel = null; }
        if (vitSel) { vitSel.classList.remove("afstel-geselecteerd"); vitSel = null; }
        if (labelSel) { labelSel.classList.remove("afstel-geselecteerd"); labelSel = null; }
        if (kastSel) { kastSel.classList.remove("afstel-geselecteerd"); kastSel = null; }
        if (boekSel) boekSel.classList.remove("afstel-geselecteerd");
        boekSel = el;
        if (boekSel) boekSel.classList.add("afstel-geselecteerd");
        boekInfo();
    }

    if (nt2El) {
        // --- slepen (delegatie op scherm 2) ---
        nt2El.addEventListener("pointerdown", (e) => {
            const el = e.target.closest(".nt2-plateau, .nt2-boek, .nt2-bord, .nt2-naam");
            if (!el) { boekSelecteer(null); return; }
            e.preventDefault();
            boekSelecteer(el);
            const r = nt2Houder.getBoundingClientRect();
            const startX = parseFloat(el.style.left);
            const startB = parseFloat(el.style.bottom);
            const muisX = e.clientX, muisY = e.clientY;
            // Het boek beweegt bewust alleen horizontaal (de hoogte/bodem is voor
            // alle vier gelijk); plateau/bord/naam blijven in beide richtingen.
            const alleenHorizontaal = el.classList.contains("nt2-boek");
            let gesleept = false;
            function beweeg(ev) {
                gesleept = true;
                const dx = (ev.clientX - muisX) / r.width * 100;
                el.style.left   = (startX + dx).toFixed(2) + "%";    // horizontaal: alleen deze laag
                if (!alleenHorizontaal) {
                    const dy = (ev.clientY - muisY) / r.height * 100;
                    el.style.bottom = (startB - dy).toFixed(2) + "%"; // verticaal: alleen deze laag
                }
                boekInfo();
            }
            function los() {
                document.removeEventListener("pointermove", beweeg);
                document.removeEventListener("pointerup", los);
                if (gesleept) boekBewaar(el);
            }
            document.addEventListener("pointermove", beweeg);
            document.addEventListener("pointerup", los);
        });

        // --- scrollwiel = schalen (boek: hoogte; plateau/bord: breedte; naam: px) ---
        nt2El.addEventListener("wheel", (e) => {
            const el = e.target.closest(".nt2-plateau, .nt2-boek, .nt2-bord, .nt2-naam");
            if (!el) return;
            e.preventDefault();
            boekSelecteer(el);
            const info = nt2Laag(el);
            if (info.prop === "fontSize") {
                const v = Math.max(1, nt2FontPx(el) + (e.deltaY < 0 ? FONT_STAP_NT2 : -FONT_STAP_NT2));
                nt2ZetSize(el, info, v.toFixed(1) + "px");
            } else {
                const v = Math.max(1, parseFloat(el.style[info.prop]) + (e.deltaY < 0 ? SCHAAL_STAP : -SCHAAL_STAP));
                nt2ZetSize(el, info, v.toFixed(2) + "%");
            }
            boekBewaar(el); boekInfo();
        }, { passive: false });
    }

    // --- toetsenbord voor scherm 2 (alleen als scherm 2 zichtbaar is) ---
    document.addEventListener("keydown", (e) => {
        if (!boekSel || !nt2Zichtbaar()) return;
        const info = nt2Laag(boekSel);
        const stap = e.shiftKey ? 1 : 0.1;
        let raak = true;
        const x = parseFloat(boekSel.style.left), b = parseFloat(boekSel.style.bottom);
        if (e.key === "ArrowLeft")        boekSel.style.left = (x - stap).toFixed(2) + "%";
        else if (e.key === "ArrowRight")  boekSel.style.left = (x + stap).toFixed(2) + "%";
        else if (e.key === "ArrowUp")     boekSel.style.bottom = (b + stap).toFixed(2) + "%";
        else if (e.key === "ArrowDown")   boekSel.style.bottom = (b - stap).toFixed(2) + "%";
        else if (e.key === "+" || e.key === "=") {
            if (info.prop === "fontSize") nt2ZetSize(boekSel, info, (nt2FontPx(boekSel) + FONT_STAP_NT2).toFixed(1) + "px");
            else nt2ZetSize(boekSel, info, (parseFloat(boekSel.style[info.prop]) + SCHAAL_STAP).toFixed(2) + "%");
        }
        else if (e.key === "-" || e.key === "_") {
            if (info.prop === "fontSize") nt2ZetSize(boekSel, info, Math.max(1, nt2FontPx(boekSel) - FONT_STAP_NT2).toFixed(1) + "px");
            else nt2ZetSize(boekSel, info, Math.max(1, parseFloat(boekSel.style[info.prop]) - SCHAAL_STAP).toFixed(2) + "%");
        }
        else raak = false;
        if (raak) { e.preventDefault(); boekBewaar(boekSel); boekInfo(); }
    });

    // ===== Scherm-2-kast (NT-prijzenkast): zelfde afstelmodus, x/y + breedte =====
    // Elk element (trofee én naambordje) is los: gecentreerd op x/y (% van het
    // paneel), schalen = breedte. Schrijft per element rechtstreeks terug naar de
    // nis in nt2Kast (trofee -> x/y/breedte, bordje -> labelX/labelY/labelBreedte).
    // Reageert op .kast-nis (trofee) én .kast-label (bordje); stopt de bubble
    // zodat het NT-boeken-spoor (op #nt-scherm-2) de selectie niet weer wist.
    function kastNisVan(el) {
        const p = +el.dataset.kastPaneel, g = +el.dataset.kastGroep, i = +el.dataset.kastNis;
        const groep = nt2Kast.panelen[p] && nt2Kast.panelen[p].groepen[g];
        return (groep && groep.nissen[i]) || null;
    }
    function kastInfo() {
        if (!kastSel) return;
        const soort = kastSel.dataset.kastType === "label" ? "bordje" : "trofee";
        infoEl.innerHTML = "<b>" + kastSel.dataset.afstelNaam + "</b> (kast-" + soort + ")<br>x: " +
            parseFloat(kastSel.style.left).toFixed(1) + "% &middot; y: " +
            parseFloat(kastSel.style.top).toFixed(1) + "% &middot; b: " +
            parseFloat(kastSel.style.width).toFixed(1) + "%";
    }
    function kastBewaar(el) {
        const nis = kastNisVan(el); if (!nis) return;
        const x = parseFloat(el.style.left).toFixed(2) + "%";
        const y = parseFloat(el.style.top).toFixed(2) + "%";
        const b = parseFloat(el.style.width).toFixed(2) + "%";
        if (el.dataset.kastType === "label") {
            nis.labelX = x; nis.labelY = y; nis.labelBreedte = b;
        } else {
            nis.x = x; nis.y = y; nis.breedte = b;
        }
    }
    function kastSelecteer(wrap) {
        if (sel) { sel.classList.remove("afstel-geselecteerd"); sel = null; }
        if (vitSel) { vitSel.classList.remove("afstel-geselecteerd"); vitSel = null; }
        if (labelSel) { labelSel.classList.remove("afstel-geselecteerd"); labelSel = null; }
        if (boekSel) { boekSel.classList.remove("afstel-geselecteerd"); boekSel = null; }
        if (kastSel) kastSel.classList.remove("afstel-geselecteerd");
        kastSel = wrap;
        if (kastSel) kastSel.classList.add("afstel-geselecteerd");
        kastInfo();
    }

    if (nt2KastEl) {
        // --- slepen (delegatie op de kast) ---
        nt2KastEl.addEventListener("pointerdown", (e) => {
            const wrap = e.target.closest(".kast-nis, .kast-label");
            if (!wrap) { kastSelecteer(null); return; }   // lege kast -> deselecteren (bubble mag naar boeken)
            e.preventDefault();
            e.stopPropagation();                          // niet door naar het NT-boeken-spoor
            kastSelecteer(wrap);
            const r = nt2KastEl.getBoundingClientRect();
            const startX = parseFloat(wrap.style.left), startY = parseFloat(wrap.style.top);
            const muisX = e.clientX, muisY = e.clientY;
            let gesleept = false;
            function beweeg(ev) {
                gesleept = true;
                const dx = (ev.clientX - muisX) / r.width * 100;
                const dy = (ev.clientY - muisY) / r.height * 100;
                wrap.style.left = (startX + dx).toFixed(2) + "%";
                wrap.style.top  = (startY + dy).toFixed(2) + "%";
                kastInfo();
            }
            function los() {
                document.removeEventListener("pointermove", beweeg);
                document.removeEventListener("pointerup", los);
                if (gesleept) kastBewaar(wrap);
            }
            document.addEventListener("pointermove", beweeg);
            document.addEventListener("pointerup", los);
        });

        // --- scrollwiel = grootte (breedte) ---
        nt2KastEl.addEventListener("wheel", (e) => {
            const wrap = e.target.closest(".kast-nis, .kast-label");
            if (!wrap) return;
            e.preventDefault();
            e.stopPropagation();
            kastSelecteer(wrap);
            const v = Math.max(1, parseFloat(wrap.style.width) + (e.deltaY < 0 ? SCHAAL_STAP : -SCHAAL_STAP));
            wrap.style.width = v.toFixed(2) + "%";
            kastBewaar(wrap); kastInfo();
        }, { passive: false });
    }

    // --- toetsenbord voor de kast (alleen als scherm 2 zichtbaar is) ---
    document.addEventListener("keydown", (e) => {
        if (!kastSel || !nt2Zichtbaar()) return;
        const stap = e.shiftKey ? 1 : 0.1;
        let raak = true;
        const x = parseFloat(kastSel.style.left), y = parseFloat(kastSel.style.top), b = parseFloat(kastSel.style.width);
        if (e.key === "ArrowLeft")        kastSel.style.left  = (x - stap).toFixed(2) + "%";
        else if (e.key === "ArrowRight")  kastSel.style.left  = (x + stap).toFixed(2) + "%";
        else if (e.key === "ArrowUp")     kastSel.style.top   = (y - stap).toFixed(2) + "%";
        else if (e.key === "ArrowDown")   kastSel.style.top   = (y + stap).toFixed(2) + "%";
        else if (e.key === "+" || e.key === "=") kastSel.style.width = (b + SCHAAL_STAP).toFixed(2) + "%";
        else if (e.key === "-" || e.key === "_") kastSel.style.width = Math.max(1, b - SCHAAL_STAP).toFixed(2) + "%";
        else raak = false;
        if (raak) { e.preventDefault(); kastBewaar(kastSel); kastInfo(); }
    });

    // Zet een afgestelde px-lettergrootte om naar een MEESCHALENDE cqi-waarde:
    // 1cqi = 1% van de vitrine-doosbreedte (container). Omdat de naamborden óók
    // in % van de doos staan, blijft de verhouding tekst↔bord constant op elk
    // venster en kan lange tekst niet buiten het bord lopen. cqi wordt berekend
    // uit de live doosbreedte, zodat de tekst nu even groot blijft als ingesteld.
    // Reeds meeschalende waarden (cqi/clamp/vw) blijven ongewijzigd.
    function grootteVoorExport(waarde) {
        const m = /^\s*([\d.]+)px\s*$/.exec(waarde || "");
        if (!m) return waarde;                     // al cqi/clamp -> laten staan
        const px = parseFloat(m[1]);
        const doosBreedte = vitrineEl ? vitrineEl.getBoundingClientRect().width : window.innerWidth;
        const cqi = (px / doosBreedte * 100).toFixed(2);
        return cqi + "cqi";
    }

    // Idem voor scherm 2: cqi t.o.v. de scherm-2-container (#nt2-boeken).
    function grootteVoorExportNt2(waarde) {
        const m = /^\s*([\d.]+)px\s*$/.exec(waarde || "");
        if (!m) return waarde;
        const breedte = nt2Houder ? nt2Houder.getBoundingClientRect().width : window.innerWidth;
        return (parseFloat(m[1]) / breedte * 100).toFixed(2) + "cqi";
    }

    // --- exporteren: bijgewerkte nisTrofeeen-arrays + kisten om te plakken ---
    paneel.querySelector("#afstel-export").addEventListener("click", () => {
        let uit = "// Afstel-export — vervang per zone de nisTrofeeen-array en de\n" +
                  "// kisten-array in schatkamerZalen.\n\n";
        schatkamerZalen.nt.zones.forEach((zone) => {
            if (!zone.nisTrofeeen) return;
            uit += "// " + zone.id + "\nnisTrofeeen: [\n";
            zone.nisTrofeeen.forEach((nis, i) => {
                const p = overrides[zone.id + ":" + i] || nis;
                uit += '    { x: "' + p.x + '", top: "' + p.top + '", hoogte: "' + p.hoogte + '" },\n';
            });
            uit += "],\n\n";
        });
        uit += "// kisten\nkisten: [\n";
        (schatkamerZalen.nt.kisten || []).forEach((k) => {
            const p = overrides["kist:" + k.kist] || k;
            uit += '    { kist: "' + k.kist + '", x: "' + p.x + '", top: "' + p.top + '", breedte: "' + p.breedte + '" },\n';
        });
        uit += "],\n";

        // Vitrine-trofeeën van de nu geopende vitrine (indien er één afgesteld
        // is). x/bodem/trofeeHoogte zijn bijgewerkt; de overige velden staan
        // ongewijzigd, zodat dit direct in nissen[] te plakken is.
        if (actieveVitrineConfig) {
            uit += "\n// Vitrine — vervang nissen[] van de geopende vitrine " +
                   "(bv. evangelienVitrine). Trofee- EN labelposities:\nnissen: [\n";
            actieveVitrineConfig.nissen.forEach((n) => {
                uit += '    { x: "' + n.x + '", trofeeHoogte: "' + n.trofeeHoogte + '"' +
                       (n.bodem ? ', bodem: "' + n.bodem + '"' : "") +
                       ', naamX: "' + n.naamX + '"' +
                       (n.naamY ? ', naamY: "' + n.naamY + '"' : "") +
                       ', naamGrootte: "' + grootteVoorExport(n.naamGrootte) + '"' +
                       ', naam: "' + n.naam + '", sleutel: "' + n.sleutel + '", basis: "' + n.basis + '" },\n';
            });
            uit += "],\n";
        }

        // NT-scherm 2 — vervang ntScherm2.boeken (+ de gedeelde maten erboven).
        uit += "\n// NT-scherm 2 — gedeelde maten in ntScherm2:\n";
        uit += '//   boekHoogte: "' + ntScherm2.boekHoogte + '", plateauBreedte: "' + ntScherm2.plateauBreedte + '", bordBreedte: "' + ntScherm2.bordBreedte +
               '", naamBreedte: "' + ntScherm2.naamBreedte + '", naamHoogte: "' + ntScherm2.naamHoogte +
               '", naamGrootte: "' + grootteVoorExportNt2(ntScherm2.naamGrootte) + '"\n';
        uit += "// vervang ntScherm2.boeken:\nboeken: [\n";
        ntScherm2.boeken.forEach((b) => {
            uit += '    { naam: "' + b.naam + '", groep: "' + b.groep + '", boek: "' + b.boek + '",\n' +
                   '      plateauX: "' + b.plateauX + '", boekX: "' + b.boekX + '", bordX: "' + b.bordX + '", naamX: "' + b.naamX + '",\n' +
                   '      boekBodem: "' + b.boekBodem +
                   '", plateauBodem: "' + b.plateauBodem + '", bordBodem: "' + b.bordBodem +
                   '", naamBodem: "' + b.naamBodem + '" },\n';
        });
        uit += "],\n";

        // NT-prijzenkast (scherm 2) — per groep het raster + offsets, of de
        // enkele nis. Elk element heeft nu een eigen positie; vervang per groep
        // de hele nissen[]-array (en laat het raster weg, het is enkel startwaarde).
        uit += "\n// NT-kast (scherm 2) — vervang per groep de nissen[] in nt2Kast.panelen:\n";
        nt2Kast.panelen.forEach((pan, p) => {
            pan.groepen.forEach((groep) => {
                uit += "// paneel " + (p + 1) + " — " + groep.zone + ":\nnissen: [\n";
                groep.nissen.forEach((n) => {
                    uit += '    { sleutel: "' + n.sleutel + '", basis: "' + n.basis + '", naam: "' + n.naam + '",\n' +
                           '      x: "' + n.x + '", y: "' + n.y + '", breedte: "' + n.breedte + '",\n' +
                           '      labelX: "' + n.labelX + '", labelY: "' + n.labelY + '", labelBreedte: "' + n.labelBreedte + '" },\n';
                });
                uit += "],\n";
            });
        });

        // Fakkelgloeden van het startscherm meenemen in dezelfde export.
        const fakkelTekst = bouwFakkelConfigTekst();
        if (fakkelTekst) uit += "\n" + fakkelTekst + "\n";

        uitvoerEl.value = uit;
        uitvoerEl.style.display = "block";
        uitvoerEl.select();
    });

    // --- reset: alle afstel-overrides wissen ---
    paneel.querySelector("#afstel-reset").addEventListener("click", () => {
        localStorage.removeItem(AFSTEL_OPSLAG);
        location.reload();
    });

    toonInfo();
}

// Hoofd-ingang van de schatkamer: opent de overzichtszaal (NT-vleugel).
function openSchatkamer() {
    zoomHeelBeeld();
    const zaal = schatkamerZalen.nt;
    const zaalEl = document.querySelector("#zaal-scherm .sk-zaal");
    bouwZaal(zaalEl, zaal);
    if (zaalEl) {
        zaalEl.classList.remove("zoomt");
        zaalEl.style.transformOrigin = "";
    }
    werkMuziekKnopBij();
    document.getElementById("zaal-scherm").style.display = "flex";
    gloeiDoorgangenOp("zaal-scherm");
    startAanwijzerTeller();
    if (afstelModus) initAfstel(zaalEl);
    // Niet in de afstelstand: daar verbergen de paneelknoppen de zaal zonder
    // sluitZaal(), en dan zou de muziek doorspelen.
    else startZaalMuziek(ZALEN_MUZIEK);
}

// Sluit de overzichtszaal: terug naar het startscherm.
function sluitZaal() {
    verbergZaal();
    stopZaalMuziek();
    toonAanwijzer();
}
// Alleen het beeld weg, de muziek loopt door (doorgang naar de albumzaal).
function verbergZaal() {
    zoomHeelBeeld();
    document.getElementById("zaal-scherm").style.display = "none";
}

// Klik op een zone: de zaal zoomt op het klikgebied in (CSS-transitie op
// transform-origin van de zone), daarna verschijnt het vitrine-detailscherm
// er met een korte tegenbeweging overheen. De zoom is een illusie — de zaal
// blijft eronder gewoon openstaan voor het uitzoomen straks.
function zoomNaarZone(zone) {
    zoomHeelBeeld();
    const zaalEl = document.querySelector("#zaal-scherm .sk-zaal");
    if (zaalEl) {
        const cx = parseFloat(zone.klik.left) + parseFloat(zone.klik.width) / 2;
        const cy = parseFloat(zone.klik.top) + parseFloat(zone.klik.height) / 2;
        zaalEl.style.transformOrigin = `${cx}% ${cy}%`;
        zaalEl.classList.add("zoomt");
    }

    setTimeout(() => {
        openVitrineScherm(zone.vitrine);
        // Zaal eronder weer rustig klaarzetten voor het uitzoomen.
        if (zaalEl) zaalEl.classList.remove("zoomt");
    }, ZOOM_MS);
}

// Opent het vitrine-detailscherm met de gegeven config (her)opgebouwd, met
// een korte inzoom-binnenkomst. "over-zaal" maakt de overlay-achtergrond
// transparant zodat de zaal eronder zichtbaar blijft tijdens de overgang.
function openVitrineScherm(config) {
    zoomHeelBeeld();
    const scherm = document.getElementById("schatkamer-scherm");
    const vitrineEl = scherm ? scherm.querySelector(".schatkamer-vitrine") : null;
    bouwVitrine(vitrineEl, config);
    scherm.classList.add("over-zaal", "zoom-entree");
    scherm.style.display = "flex";
    setTimeout(() => scherm.classList.remove("zoom-entree"), ZOOM_MS + 50);
}

// Terug-knop in een vitrine: korte uitzoom, daarna komt de zaal eronder weer
// tevoorschijn (die stond nog open).
function sluitSchatkamer() {
    zoomHeelBeeld();
    const scherm = document.getElementById("schatkamer-scherm");
    scherm.classList.add("zoom-exit");
    setTimeout(() => {
        scherm.classList.remove("zoom-exit");
        scherm.style.display = "none";
    }, ZOOM_MS - 40);
}

function openInstellingen() {
    zoomHeelBeeld();
    werkGeluidKnopBij();
    werkMuziekKnopBij();
    document.getElementById("instellingen-scherm").style.display = "flex";
}
function sluitInstellingen() {
    document.getElementById("instellingen-scherm").style.display = "none";
}

// --- Steun de Bijbelkidsquiz (Instellingen → Over dit spel) ------------------
// Zelfde patroon als de naslagschermen: het ouderscherm gaat dicht, dit
// scherm open, en Terug draait dat precies om. De inhoud komt uit NL.steun in
// lang/nl.js en wordt bij elke opening opnieuw opgebouwd, zodat een
// tekstwijziging in het taalbestand meteen doorwerkt zonder HTML aan te raken.
function openSteun() {
    vulSteunScherm();
    document.getElementById("instellingen-scherm").style.display = "none";
    document.getElementById("steun-scherm").style.display = "flex";
    // Altijd bovenaan beginnen; een onthouden scrollstand is hier verwarrend.
    const box = document.querySelector("#steun-scherm .quiz-box");
    if (box) box.scrollTop = 0;
}

function sluitSteun() {
    document.getElementById("steun-scherm").style.display = "none";
    document.getElementById("instellingen-scherm").style.display = "flex";
}

// Bouwt het steunscherm op uit NL.steun. Bewust met DOM-methodes en
// textContent in plaats van innerHTML: de echte teksten komen er later in en
// mogen dan gewoon &, < of > bevatten zonder dat er iets stukgaat.
function vulSteunScherm() {
    const doel = document.getElementById("steun-inhoud");
    if (!doel) return;

    const t = (typeof NL !== "undefined" && NL.steun) || null;
    if (!t) return;   // taalbestand niet geladen: de HTML-vangnetteksten blijven staan

    doel.innerHTML = "";

    const zetTekst = (id, tekst) => {
        const el = document.getElementById(id);
        if (el && tekst) el.textContent = tekst;
    };
    zetTekst("steun-titel", t.titel);
    zetTekst("steun-kvk", t.kvk);
    zetTekst("steun-terug-boven", t.terugBoven);
    zetTekst("steun-terug-onder", t.terugOnder);

    (t.blokken || []).forEach((blok) => {
        if (blok.kop) {
            const kop = document.createElement("h3");
            kop.className = "naslag-kop";
            kop.textContent = blok.kop;
            doel.appendChild(kop);
        }

        (blok.items || []).forEach((item) => doel.appendChild(maakAlinea(item)));

        if (blok.link) {
            // Bewust een <button> met openTabblad() en niet een <a>: knoppen in dit
            // spel erven hun lettertype van de browser, dus een <a> met dezelfde
            // classes zou in een ander font renderen. openTabblad() verbreekt de
            // koppeling van het nieuwe tabblad met dit venster.
            const knop = document.createElement("button");
            knop.className = "answer-btn niveau-btn niveau-advanced menu-knop-blauw";
            knop.textContent = blok.link.label;
            knop.onclick = () => openTabblad(blok.link.url);
            doel.appendChild(knop);
        }
    });
}

// Eén tekstregel voor de lees-schermen. Een gewone string wordt een alinea; een
// item {datum, tekst} krijgt de datum in goud vooraan, zoals een lemma in het
// woordenboek \u2014 zo leest een groeiende lijst als een tijdlijn.
function maakAlinea(item) {
    const p = document.createElement("p");
    p.className = "naslag-item";
    if (typeof item === "string") {
        p.textContent = item;
    } else {
        const datum = document.createElement("span");
        datum.className = "naslag-term";
        datum.textContent = item.datum;
        p.appendChild(datum);
        p.appendChild(document.createTextNode(" \u2014 " + item.tekst));
    }
    return p;
}

function wisselGeluid() {
    geluidAan = !geluidAan;
    localStorage.setItem("geluidAan", geluidAan ? "aan" : "uit");
    werkGeluidKnopBij();
}
// Muziek staat los van Geluid. Uit in een zaal: uitfaden; aan: weer infaden.
function wisselMuziek() {
    muziekAan = !muziekAan;
    localStorage.setItem("muziekAan", muziekAan ? "aan" : "uit");
    if (muziekAan) startZaalMuziek(zaalMuziekGewenst);
    else zetZaalMuziekStil();
    werkMuziekKnopBij();
}
// Eén schakelaar, twee plekken: de knop in Instellingen en de ronde knop in
// de Schatkamer-zaal.
function werkMuziekKnopBij() {
    const knop = document.getElementById("muziek-knop");
    if (knop) {
        knop.textContent = muziekAan ? "Muziek: aan" : "Muziek: uit";
        knop.classList.toggle("geluid-uit", !muziekAan);
    }
    document.querySelectorAll(".zaal-muziek-knop").forEach((k) => {
        k.classList.toggle("uit", !muziekAan);
        k.setAttribute("aria-pressed", muziekAan ? "true" : "false");
        k.title = muziekAan ? "Muziek uitzetten" : "Muziek aanzetten";
    });
}
function werkGeluidKnopBij() {
    const knop = document.getElementById("geluid-knop");
    if (!knop) return;
    knop.textContent = geluidAan ? "Geluid: aan" : "Geluid: uit";
    knop.classList.toggle("geluid-uit", !geluidAan);
}

function eindScherm() {
    // De ronde is afgelopen: de Terug-knop van de ronde verdwijnt. Het eindscherm
    // heeft hieronder zijn eigen knop terug naar het startscherm.
    const rondeStopKnop = document.getElementById("ronde-stop-knop");
    if (rondeStopKnop) rondeStopKnop.style.display = "none";

    if (oefenModus) {
        const stopKnop = document.getElementById("oefen-stop-knop");
        if (stopKnop) stopKnop.style.display = "none";

        const quizBox = document.querySelector("#quiz-scherm .quiz-box");
        if (quizBox) {
            quizBox.innerHTML = `
                <h2 class="quiz-title">Goed geoefend!</h2>
                <p class="quiz-question">Je had ${score} van de ${vragen.length} goed.</p>
                <p class="quiz-question">In de oefenmodus telt het niet mee — je kunt zo vaak oefenen als je wilt.</p>
                <button class="answer-btn niveau-terug" onclick="terugNaarStartscherm()">Terug</button>
            `;
        }
        return;
    }

    // Verborgen Schat: voorlopig geen beloning-/10-goed-logica. Een eenvoudig
    // slot met de score en een Terug-knop, los van de trofee-/kist-afhandeling.
    if (gekozenModus === "verborgen") {
        // Winvoorwaarde: alle vragen goed (10/10). Dan is de Verborgen Schat ontdekt
        // en zetten we de vlag, zodat de naslagpagina ontgrendelt. Idempotent —
        // opnieuw spelen mag en houdt de vlag gewoon op "waar".
        const allesGoed = score === vragen.length;
        if (allesGoed) {
            localStorage.setItem(profielSleutel("verborgenschat_voltooid"), "waar");
        }

        const slotRegel = allesGoed
            ? "Je hebt de Verborgen Schat ontdekt! 💎"
            : "Nog niet alles goed — probeer het opnieuw om de Verborgen Schat te ontdekken.";

        const quizBox = document.querySelector("#quiz-scherm .quiz-box");
        if (quizBox) {
            quizBox.innerHTML = `
                <h2 class="quiz-title">Verborgen Schat</h2>
                <p class="quiz-question">Je had er ${score} van de ${vragen.length} goed.</p>
                <p class="quiz-question">${slotRegel}</p>
                <button class="answer-btn niveau-terug" onclick="terugNaarStartscherm()">Terug naar startscherm</button>
            `;
        }
        return;
    }

    const alleGoed = score === vragen.length;
    const trofeeKleur = niveauNaarTrofee[gekozenNiveau]; // brons / zilver / goud

    // Het aantal goede antwoorden van deze ronde vastleggen, zodat de XP-balk
    // op het startscherm het ronderesultaat toont (terugNaarStartscherm reset
    // straks score/huidigeXP, daarom hier bewaren).
    // De testvlag ?sterren=&winst= (plakboekTest) slaat alleen het plakboek
    // op: geen XP, trofee, schildpunt of kist.
    if (!plakboekTest) laatsteRondeGoed = score;

    // Alleen bij 10/10 verdient de speler de trofee voor dit boek + niveau.
    // setTrofeeNiveau downgradet nooit, dus een al behaalde hogere trofee blijft.
    // Bij 10/10 verdient de speler bovendien één schildpunt voor deze
    // boek+niveau-combinatie, maar alleen als dat punt nog niet eerder
    // verdiend was — opnieuw spelen levert geen extra punt op.
    if (alleGoed && gekozenBoek && gekozenNiveau && !plakboekTest) {
        const boekKey = boekNaarKey[gekozenBoek];
        if (boekKey && trofeeKleur) {
            setTrofeeNiveau(boekKey, trofeeKleur);
        }
        if (boekKey && !isSchildpuntVerdiend(boekKey, gekozenNiveau)) {
            setSchildpuntVerdiend(boekKey, gekozenNiveau);
            updateSchildpuntenWeergave();
        }
    }

    // Bij 10/10 in de schatkist-modus verdient de speler de schatkist van dit
    // niveau (brons/zilver/goud). setKistStatus werkt de prijzenkast meteen bij.
    if (alleGoed && gekozenModus === "kist" && trofeeKleur && !plakboekTest) {
        setKistStatus(trofeeKleur, "verdiend");
    }

    // Plakboek: 10/10 in een boek- of schatkistronde levert sterren op naar
    // het niveau: brons 1, zilver 2, goud 3 (zie plakboekRondeAf). Zonder
    // winst null: het eindscherm toont dan alleen de huidige stand. Doet
    // niets zolang het plakboek uit staat.
    const plakboek = alleGoed && trofeeKleur
        ? plakboekRondeAf(trofeeKleur)
        : null;

    const quizBox = document.querySelector("#quiz-scherm .quiz-box");

    const titel = alleGoed ? "Quiz voltooid!"
        : score >= BIJNA_GRENS ? "Bijna gelukt!"
        : "Goed geprobeerd!";

    // Terugblik met uitleg na de ronde (zie startTerugblik). null = niets te tonen.
    terugblik = maakTerugblik();

    // Hulpzin + "Vragen nalezen" bij een niet gehaalde boekronde (zie
    // maakNalezenHulp). Staat aan het eind van de terugblik; is er geen
    // terugblik, dan hier op het eindscherm. Dat laatste is een vangnet: sinds
    // deel 1 van de terugblik alle fouten bevat, heeft elke niet gehaalde
    // ronde een terugblik.
    nalezenHulp = maakNalezenHulp();

    const scoreRegel = `Je had er ${score} van de ${vragen.length} goed.`;

    const xpRegel = `Je hebt in deze ronde ${score * 100} XP verdiend.`;

    // Slotbericht hangt af van de modus: een evangelie-trofee of een schatkist.
    // Het bijvoeglijk naamwoord komt uit een vaste lijst: kleur + "en" geeft
    // wel "zilveren" en "gouden", maar "bronsen" in plaats van "bronzen".
    const kleurNamen = { brons: "bronzen", zilver: "zilveren", goud: "gouden" };
    let slotRegel;
    if (gekozenModus === "kist") {
        slotRegel = alleGoed
            ? `Je hebt de ${kleurNamen[trofeeKleur]} schatkist verdiend! 🏆`
            : `Probeer het opnieuw om de ${kleurNamen[trofeeKleur]} schatkist te verdienen!`;
    } else {
        slotRegel = alleGoed
            ? `Je hebt de ${kleurNamen[trofeeKleur]} ${gekozenBoek}-trofee verdiend! 🏆`
            : `Probeer het opnieuw om de ${kleurNamen[trofeeKleur]} ${gekozenBoek}-trofee te halen!`;
    }

    quizBox.innerHTML = `
        <h2 class="quiz-title">${titel}</h2>

        ${plakboekSterrenHtml(plakboek)}

        <p class="quiz-question">${scoreRegel}</p>

        <p class="quiz-question">${xpRegel}</p>

        <p class="quiz-question">${slotRegel}</p>

        ${terugblik ? "" : nalezenHulpHtml("tb-hulp", "answer-btn")}

        ${terugblik
            ? `<button class="answer-btn" onclick="startTerugblik()">Bekijk je antwoorden en de uitleg</button>`
            : `<button class="answer-btn" onclick="terugNaarStartscherm()">Terug naar startscherm</button>`}
    `;
}

// --- Terugblik na de ronde ----------------------------------------------------
// Na het eindscherm van een meetellende ronde (boekquiz of schatkist; niet de
// oefenmodus en niet de Verborgen Schat) komen de fouten terug en kan de speler
// de uitleg lezen die in de quiz zelf bewust niet getoond wordt.
//
// Deel 1: ALLE fout beantwoorde vragen, met of zonder uitleg, één pagina per
//         vraag, alleen een knop vooruit. Bewust geen knop om dit deel over te slaan:
//         het goede antwoord komt altijd langs. Een vraag zonder uitleg toont
//         vraag, antwoorden en bijbelplaats, zonder uitlegblok. Of een uitleg
//         al gelezen is, speelt hier geen rol: een fout komt altijd terug.
// Deel 2: tegels voor de goed beantwoorde vragen MET uitleg. Al gelezen uitleg
//         staat er standaard niet bij; een knop haalt die erbij. Een uitleg
//         gaat altijd terug naar de lijst (de laatste alleen nog daarheen);
//         "Terug naar startscherm" in de lijst sluit af.
// Een leeg deel wordt overgeslagen. Zijn beide leeg (alles goed, en geen nieuwe
// uitleg om te lezen), dan is er geen terugblik en houdt het eindscherm zijn
// gewone knop terug naar het startscherm.
//
// Wat gelezen is, wordt per speler bewaard onder speler_<id>_uitleg_gelezen.
// Vragen hebben geen eigen id; de sleutel is een korte hash van de vraagtekst
// (dezelfde herkenning als het ontdubbelen in kiesWillekeurigeVragen). Wordt
// een vraagtekst later herschreven, dan telt die uitleg weer als nieuw.
// Lezen levert bewust geen punten of andere beloning op.

let terugblik = null;

function uitlegSleutel(vraagTekst) {
    // FNV-1a, 32 bits: kort, stabiel en ruim uniek genoeg voor ~1000 vragen.
    let h = 0x811c9dc5;
    for (let i = 0; i < vraagTekst.length; i++) {
        h ^= vraagTekst.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(36);
}

function leesGelezenUitleg() {
    try {
        const lijst = JSON.parse(localStorage.getItem(profielSleutel("uitleg_gelezen")));
        return new Set(Array.isArray(lijst) ? lijst : []);
    } catch (e) {
        return new Set();
    }
}

function markeerUitlegGelezen(sleutel) {
    const gelezen = leesGelezenUitleg();
    if (gelezen.has(sleutel)) return;
    gelezen.add(sleutel);
    localStorage.setItem(profielSleutel("uitleg_gelezen"), JSON.stringify([...gelezen]));
}

// Stelt de terugblik voor de zojuist gespeelde ronde samen. Geeft null terug
// als er niets te tonen is.
function maakTerugblik() {
    const gelezen = leesGelezenUitleg();
    const beantwoord = vragen
        .filter((q) => q.gegevenAntwoord !== undefined)
        .map((q) => ({
            vraagTekst: q.vraag,
            gegeven: q.gegevenAntwoord,
            correct: q.correct,
            uitleg: q.uitleg || "",
            bijbelplaats: q.bijbelplaats,
            sleutel: uitlegSleutel(q.vraag),
            goed: q.gegevenAntwoord === q.correct
        }));
    beantwoord.forEach((item) => { item.alGelezen = gelezen.has(item.sleutel); });

    // Deel 1: elke fout, met of zonder uitleg. alGelezen telt hier niet mee.
    const fout = beantwoord.filter((item) => !item.goed);
    // Deel 2: alleen goed beantwoorde vragen met uitleg.
    const goed = beantwoord.filter((item) => item.goed && item.uitleg);
    // Of een tegel standaard zichtbaar is, hangt af van de stand bij het begin
    // van de terugblik (alGelezen). Een tegel die je nu opent, blijft dus in
    // het overzicht staan, met een vinkje.
    const heeftNieuweTegels = goed.some((item) => !item.alGelezen);

    if (fout.length === 0 && !heeftNieuweTegels) return null;
    return { fout, goed, heeftNieuweTegels, foutIndex: 0, toonGelezen: false };
}

function startTerugblik() {
    if (!terugblik) { terugNaarStartscherm(); return; }
    if (terugblik.fout.length > 0) {
        toonTerugblikFout();
    } else {
        toonTerugblikOverzicht();
    }
}

// De bijbelplaats onder het goede antwoord, in dezelfde notatie als in de quiz
// na het antwoorden. Zonder bijbelplaats vervalt de regel.
function terugblikBijbelplaatsHtml(bijbelplaats) {
    return bijbelplaatsHtml(bijbelplaats, { klasse: "tb-bijbelplaats" });
}

// De uitleg in alinea's, zoals op de Vragen & uitleg-pagina.
function terugblikUitlegHtml(uitleg) {
    const alineas = String(uitleg).split(/\n\s*\n/).filter((a) => a.trim() !== "");
    return `<div class="uitleg tb-uitleg">` + alineas.map((a) => `<p>${a}</p>`).join("") + `</div>`;
}

function toonTerugblikPagina(html) {
    const quizBox = document.querySelector("#quiz-scherm .quiz-box");
    if (!quizBox) return;
    quizBox.innerHTML = html;
    quizBox.scrollTop = 0;
}

// Deel 1: één fout beantwoorde vraag.
function toonTerugblikFout() {
    const nr = terugblik.foutIndex;
    const item = terugblik.fout[nr];
    // Alleen echte uitleg telt als gelezen; een vraag zonder uitleg laat niets na.
    if (item.uitleg) markeerUitlegGelezen(item.sleutel);
    // Drie gevallen voor de knop: nog een fout te gaan ("Volgende vraag →"),
    // de laatste fout met daarna de lijst ("Naar je goede antwoorden →"), of
    // de laatste fout zonder lijst. Dat laatste is de laatste pagina van de
    // terugblik: dan hulpzin + "Vragen nalezen", en "Terug naar startscherm".
    const isLaatsteFout = nr === terugblik.fout.length - 1;
    const isLaatst = isLaatsteFout && !terugblik.heeftNieuweTegels;
    const knopTekst = !isLaatsteFout ? "Volgende vraag →"
        : isLaatst ? "Terug naar startscherm"
        : "Naar je goede antwoorden →";

    toonTerugblikPagina(`
        <h2 class="quiz-title">Terugblik</h2>
        <p class="tb-stap">Fout beantwoord · ${nr + 1} van ${terugblik.fout.length}</p>
        <p class="tb-vraag">${item.vraagTekst}</p>
        <div class="tb-antwoord tb-antwoord-fout">
            <span class="tb-label">Jouw antwoord</span>${item.gegeven}
        </div>
        <div class="tb-antwoord tb-antwoord-goed">
            <span class="tb-label">Het goede antwoord</span>${item.correct}
        </div>
        ${terugblikBijbelplaatsHtml(item.bijbelplaats)}
        ${item.uitleg ? terugblikUitlegHtml(item.uitleg) : ""}
        <div class="tb-knoppen">
            ${isLaatst ? nalezenHulpHtml("tb-hulp", "answer-btn tb-knop") : ""}
            <button class="answer-btn tb-knop tb-knop-hoofd" onclick="terugblikFoutVolgende()">${knopTekst}</button>
        </div>
    `);
}

function terugblikFoutVolgende() {
    terugblik.foutIndex++;
    if (terugblik.foutIndex < terugblik.fout.length) {
        toonTerugblikFout();
    } else if (terugblik.heeftNieuweTegels) {
        toonTerugblikOverzicht();
    } else {
        sluitTerugblik();
    }
}

// De tegels die nu in het overzicht staan, in vaste volgorde.
function terugblikTegels() {
    return terugblik.goed.filter((item) => terugblik.toonGelezen || !item.alGelezen);
}

// Deel 2: het overzicht.
function toonTerugblikOverzicht() {
    const gelezen = leesGelezenUitleg();
    const tegels = terugblikTegels().map((item, i) => {
        const merk = gelezen.has(item.sleutel)
            ? `<span class="tb-merk tb-merk-gelezen" aria-label="gelezen">✓</span>`
            : `<span class="tb-merk tb-merk-nieuw">nieuw</span>`;
        return `<button type="button" class="tb-tegel" onclick="openTerugblikTegel(${i})">${merk}<span class="tb-tegel-vraag">${item.vraagTekst}</span></button>`;
    }).join("");

    // De wisselknop alleen als er eerder gelezen uitleg is om bij te halen.
    const heeftGelezen = terugblik.goed.some((item) => item.alGelezen);
    const wissel = heeftGelezen
        ? `<button class="answer-btn tb-knop" onclick="wisselTerugblikGelezen()">${terugblik.toonGelezen ? "Verberg wat ik al gelezen heb" : "Toon ook wat ik al gelezen heb"}</button>`
        : "";

    toonTerugblikPagina(`
        <h2 class="quiz-title">Terugblik</h2>
        <p class="tb-stap">Bij deze vragen hoort uitleg. Tik op een vraag om die te lezen.</p>
        <div class="tb-tegels">${tegels}</div>
        <div class="tb-knoppen">
            ${wissel}
            ${nalezenHulpHtml("tb-hulp", "answer-btn tb-knop")}
            <button class="answer-btn tb-knop tb-knop-hoofd" onclick="sluitTerugblik()">Terug naar startscherm</button>
        </div>
    `);
}

function wisselTerugblikGelezen() {
    terugblik.toonGelezen = !terugblik.toonGelezen;
    toonTerugblikOverzicht();
}

// Uitleg van één tegel; "Volgende uitleg →" opent de volgende tegel uit het
// overzicht. Bij de laatste tegel is er alleen "← Terug naar de lijst", zodat
// de laatste uitleg nooit rechtstreeks naar het startscherm gaat en "Vragen
// nalezen" in de lijst niet wordt overgeslagen.
function openTerugblikTegel(i) {
    const tegels = terugblikTegels();
    const item = tegels[i];
    if (!item) { sluitTerugblik(); return; }
    markeerUitlegGelezen(item.sleutel);

    toonTerugblikPagina(`
        <h2 class="quiz-title">Terugblik</h2>
        <p class="tb-stap">Goed beantwoord · ${i + 1} van ${tegels.length}</p>
        <p class="tb-vraag">${item.vraagTekst}</p>
        <div class="tb-antwoord tb-antwoord-goed">
            <span class="tb-label">Het goede antwoord</span>${item.correct}
        </div>
        ${terugblikBijbelplaatsHtml(item.bijbelplaats)}
        ${terugblikUitlegHtml(item.uitleg)}
        <div class="tb-knoppen tb-knoppen-rij">
            ${i === tegels.length - 1
                ? `<button class="answer-btn tb-knop tb-knop-hoofd" onclick="toonTerugblikOverzicht()">← Terug naar de lijst</button>`
                : `<button class="answer-btn tb-knop" onclick="toonTerugblikOverzicht()">← Terug naar de lijst</button>
            <button class="answer-btn tb-knop tb-knop-hoofd" onclick="openTerugblikTegel(${i + 1})">Volgende uitleg →</button>`}
        </div>
    `);
}

function sluitTerugblik() {
    terugblik = null;
    terugNaarStartscherm();
}

// --- Hulp na een niet gehaalde ronde ------------------------------------------
// Een zin die naar Bijbeltraining wijst, met een knop die meteen het Nalezen van
// dit boek + niveau opent. Alleen bij een boekronde met minder dan alles goed;
// niet bij de oefenmodus, de schatkist (vragen uit alle boeken) of de Verborgen
// Schat — daar bestaat geen Nalezen bij één boek. De teksten staan in
// NL.nalezenHulp (lang/nl.js).
//
// Plaats: aan het eind van de terugblik, zodat deel 1 (de fouten) verplicht
// blijft. Is er geen terugblik, dan staat hij op het eindscherm.
let nalezenHulp = null;

// Grens tussen "bijna" en "verder" na een niet gehaalde ronde: vanaf zoveel goed
// is het "bijna". Eén waarde voor de titel van het eindscherm en voor de
// hulpzin uit NL.nalezenHulp, zodat die twee altijd bij elkaar passen.
const BIJNA_GRENS = 8;

// Legt boek, niveau en score vast in eindScherm(). null = niets tonen.
function maakNalezenHulp() {
    if (oefenModus || gekozenModus !== "boek") return null;
    if (!gekozenBoek || !gekozenNiveau || score >= vragen.length) return null;
    return { boek: gekozenBoek, niveau: gekozenNiveau, score };
}

// Zin + knop als HTML. Zin en knop krijgen de classes van het scherm waar ze
// staan (eindscherm of terugblik). Leeg als er niets te tonen is.
function nalezenHulpHtml(zinClass, knopClass) {
    const t = (typeof NL !== "undefined" && NL.nalezenHulp) || null;
    if (!nalezenHulp || !t) return "";
    const zin = (nalezenHulp.score >= BIJNA_GRENS ? t.bijna : t.verder)
        .replace("{titel}", boekNiveauTitel(nalezenHulp.boek, nalezenHulp.niveau));
    return `<p class="${zinClass}">${zin}</p>
            <button class="${knopClass}" onclick="openNalezenVanuitEindscherm()">${t.knop}</button>`;
}

// Sluit de ronde netjes af en opent Nalezen van dit boek + niveau. De stack is
// daarna leeg, dus Terug in de vragenlijst gaat naar het startscherm.
function openNalezenVanuitEindscherm() {
    const hulp = nalezenHulp;
    if (!hulp) return;
    nalezenHulp = null;
    terugblik = null;
    terugNaarStartscherm();          // leegt ook de stack en onBoek/onNiveau

    onBoek = hulp.boek;
    onNiveau = hulp.niveau;
    bouwVuLijst();
    gaNaarScherm("vu-lijst-scherm");
}

// --- Plakboek, fase 1: sterren ------------------------------------------------
// Drie sterplekken. Een boek- of schatkistronde met alles goed levert sterren
// op naar het niveau (plakboekSterrenPerKleur: brons 1, zilver 2, goud 3), ook
// als de trofee of kist al gewonnen is. Zijn de drie plekken vol, dan komt er
// één plaatje bij het tegoed en schuift wat er overblijft door naar de
// volgende set: stand 2 + zilver = 4 geeft één plaatje en stand 1, stand 2 +
// goud = 5 geeft één plaatje en stand 2. De stand is dus altijd 0, 1 of 2.
// Oefenmodus en Verborgen Schat komen hier niet langs (eigen tak in
// eindScherm). De plaatjes zelf komen in een latere fase.
//
// Opslag per speler, in de stijl van trofee_/kist_/schildpunt_:
//   speler_<id>_plakboek_sterren         = sterren in de lopende set (0–2),
//                                          als tekst
//   speler_<id>_plakboek_plaatjes_tegoed = aantal, als tekst
//   speler_<id>_plakboek_ongezien        = JSON-lijst van wat het album nog
//       niet heeft laten zien, in volgorde: "ster" per nieuwe ster, en "set"
//       zodra een set vol werd (zie fase 2, openAlbum). Stand 2 + zilver
//       geeft ["ster", "set", "ster"].
// Alleen met plakboekAan; in de demomodus (?demo=) wordt niets opgeslagen.
const plakboekSterrenPerKleur = { brons: 1, zilver: 2, goud: 3 };

// De stand van de lopende set; afwezig of ongeldig = 0. Ruimt meteen de
// sleutels van de oude regel op (één ster per kleur,
// speler_<id>_plakboek_ster_<brons|zilver|goud>). Het plakboek was toen nog
// niet live, dus er hoeft niets omgerekend te worden.
function leesPlakboekSterren() {
    ["brons", "zilver", "goud"].forEach((k) => localStorage.removeItem(profielSleutel(`plakboek_ster_${k}`)));
    const aantal = parseInt(localStorage.getItem(profielSleutel("plakboek_sterren")), 10);
    return aantal >= 0 && aantal <= 2 ? aantal : 0;
}

function leesPlaatjesTegoed() {
    const aantal = parseInt(localStorage.getItem(profielSleutel("plakboek_plaatjes_tegoed")), 10);
    return aantal > 0 ? aantal : 0;
}

// Verwerkt een gewonnen ronde. Geeft terug wat het eindscherm moet tonen:
// voor = de stand vóór deze ronde, na = de stand erna, setVol = of er een set
// vol werd. Meer dan één set per ronde kan niet: hooguit 2 + 3 = 5.
function plakboekRondeAf(kleur) {
    const erbij = plakboekSterrenPerKleur[kleur];
    if (!plakboekAan || demoNiveau || !erbij) return null;

    const voor = leesPlakboekSterren();
    const uitkomst = { voor, na: voor, setVol: false };
    const ongezien = leesOngezien();
    for (let i = 0; i < erbij; i++) {
        uitkomst.na++;
        ongezien.push("ster");
        if (uitkomst.na === 3) {
            localStorage.setItem(profielSleutel("plakboek_plaatjes_tegoed"), String(leesPlaatjesTegoed() + 1));
            uitkomst.na = 0;
            uitkomst.setVol = true;
            ongezien.push("set");
        }
    }
    localStorage.setItem(profielSleutel("plakboek_sterren"), String(uitkomst.na));
    bewaarOngezien(ongezien);
    return uitkomst;
}

// De drie sterren als podium: links, in het midden (iets hoger) en rechts.
// Ze horen bij geen niveau; ze vullen in plakboekVulvolgorde: links, rechts,
// en als laatste het midden. Alle drie zijn dezelfde gele ster (#ps-ster-geel
// in index.html). Gehaald = in kleur, niet gehaald = het donkere silhouet van
// de Schatkamer (.sk-schaduw). Een nieuwe ster krijgt een korte
// verschijn-animatie; geeft een ronde er meer, dan vliegen ze na elkaar
// binnen in de vulvolgorde. Bij een volle set staan alle drie in kleur, met
// een melding die verschijnt als de laatste ster geland is en na een paar
// seconden wegvalt; het restje voor de volgende set is daarna in het album en
// bij de volgende ronde te zien.
const plakboekPlekken = ["links", "midden", "rechts"];
const plakboekVulvolgorde = ["links", "rechts", "midden"];

// Tijd tussen het begin van twee nieuwe sterren op het eindscherm, in
// seconden, en wanneer de eerste geland is (0,25 s wachten + 1,5 s spiraal,
// of 0,25 s + 0,6 s fade-in; zie .ps-ster-nieuw en .ps-melding in de CSS).
const PS_START = 0.25;
function psTiming() {
    const rustig = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return rustig ? { tussen: 0.3, geland: 0.85 } : { tussen: 0.6, geland: 1.75 };
}

// Het podium zelf, gedeeld door het eindscherm en het albumscherm. gehaald =
// hoeveel plekken in kleur staan (in vulvolgorde); nieuw = lijst van plekken
// die binnenvliegen, in volgorde; tussen = seconden tussen hun starts (0 =
// allemaal tegelijk); extraClass bepaalt de maat (leeg = eindscherm,
// "ps-groot" = album). Onder een nieuwe ster ligt een silhouet (.ps-wacht)
// met dezelfde vertraging: tot de vlucht begint, ziet de plek eruit als een
// lege plek, en bij de start verdwijnt het.
function plakboekPodiumHtml(gehaald, nieuw, extraClass, tussen = 0) {
    const sterren = plakboekPlekken.map((plek) => {
        const classes = ["ps-ster"];
        if (plakboekVulvolgorde.indexOf(plek) >= gehaald) classes.push("sk-schaduw");
        const volgnr = nieuw.indexOf(plek);
        const isNieuw = volgnr >= 0;
        if (isNieuw) classes.push("ps-ster-nieuw");
        const vertraging = isNieuw
            ? ` style="animation-delay: ${(PS_START + volgnr * tussen).toFixed(2)}s"` : "";
        const silhouet = isNieuw
            ? `<svg class="ps-ster sk-schaduw ps-wacht"${vertraging} aria-hidden="true"><use href="#ps-ster-geel"/></svg>` : "";
        return `<div class="ps-plek ps-${plek}${isNieuw ? " ps-plek-nieuw" : ""}">` + silhouet +
            `<svg class="${classes.join(" ")}"${vertraging} aria-hidden="true"><use href="#ps-ster-geel"/></svg></div>`;
    }).join("");
    return `<div class="ps-sterren${extraClass ? " " + extraClass : ""}">${sterren}</div>`;
}

// uitkomst = wat plakboekRondeAf teruggaf, of null als er niets bij kwam.
function plakboekSterrenHtml(uitkomst) {
    if (!plakboekAan) return "";
    if (!uitkomst) return plakboekPodiumHtml(leesPlakboekSterren(), [], "");

    const gehaald = uitkomst.setVol ? 3 : uitkomst.na;
    const nieuw = plakboekVulvolgorde.slice(uitkomst.voor, gehaald);
    const { tussen, geland } = psTiming();
    const t = (typeof NL !== "undefined" && NL.plakboek) || null;
    // De melding wacht tot de laatste nieuwe ster geland is.
    const wacht = (geland + Math.max(nieuw.length - 1, 0) * tussen).toFixed(2);
    const melding = uitkomst.setVol && t
        ? `<p class="ps-melding" style="animation-delay: ${wacht}s">${t.setVol}</p>` : "";
    return plakboekPodiumHtml(gehaald, nieuw, "", tussen) + melding;
}

// Testvlag ?sterren=N&winst=brons|zilver|goud, alleen samen met
// ?plakboek=aan: zet de stand van de lopende set op N (0–2) en opent meteen
// het eindscherm van een 10/10-ronde (Matteüs) op dat niveau. Alleen de
// plakboeksleutels worden geschreven (plakboek_sterren, plakboek_ongezien,
// plakboek_plaatjes_tegoed); eindScherm slaat met deze vlag geen XP, trofee,
// schildpunt of kist op. plakboek_ongezien begint leeg, zodat het album
// precies deze ronde afspeelt. Daarna gaan sterren= en winst= uit de URL, zodat
// herladen het gewone spel geeft en het album de reeks afspeelt. Ongeldige
// waarden: de vlag doet niets.
const plakboekTest = (() => {
    if (!plakboekAan) return null;
    const p = new URLSearchParams(window.location.search);
    const kleur = p.get("winst");
    const sterren = p.get("sterren");
    if (!["brons", "zilver", "goud"].includes(kleur) || !/^[0-2]$/.test(sterren || "")) return null;
    return { kleur, sterren: Number(sterren) };
})();

function startPlakboekTest() {
    if (!plakboekTest || demoNiveau) return;
    const niveau = Object.keys(niveauNaarTrofee).find((n) => niveauNaarTrofee[n] === plakboekTest.kleur);
    localStorage.setItem(profielSleutel("plakboek_sterren"), String(plakboekTest.sterren));
    bewaarOngezien([]);

    const url = new URL(window.location.href);
    url.searchParams.delete("sterren");
    url.searchParams.delete("winst");
    history.replaceState(null, "", url);

    document.querySelectorAll(".quiz-overlay").forEach((el) => { el.style.display = "none"; });
    openBoek("Matteüs", { vergrendel: false });
    kiesNiveau(niveau);
    vragen.forEach((q) => { q.gegevenAntwoord = q.correct; });
    huidigeVraag = vragen.length;
    score = vragen.length;
    eindScherm();
}

// --- Plakboek, fase 2: de lantaarn en het albumscherm -------------------------
// Alleen met plakboekAan. De lantaarn linksonder op het startscherm opent dan
// het Bijbelkidsalbum (zie initAlbumLantaarnZone; zonder vlag doet hij niets)
// en krijgt het opschrift "Bijbelkidsalbum". Staat er in plakboek_ongezien
// nog iets, dan licht de lantaarn op (.album-nieuw). Bij het openen van het
// album telt alles als gezien: de lijst gaat leeg en de gloed uit.
//
// Het album speelt de lijst in volgorde af: elke "ster" vliegt met de spiraal
// van het eindscherm binnen op de eerstvolgende lege plek, en bij "set"
// stralen de drie sterren even en vervagen ze daarna naar schaduw (de set
// begint opnieuw). Zijn er meer dan één volle set verdiend sinds het vorige
// bezoek, dan speelt alleen de laatste set af (plus wat daarna kwam). De
// beginstand volgt uit de huidige stand, achterwaarts teruggerekend door de
// lijst: vóór een "ster" lag er één minder, vóór een "set" lagen er drie.
// Andere waarden (de kleuren van de oude regel) worden overgeslagen.
function leesOngezien() {
    try {
        const lijst = JSON.parse(localStorage.getItem(profielSleutel("plakboek_ongezien")));
        return Array.isArray(lijst) ? lijst.filter((s) => s === "ster" || s === "set") : [];
    } catch (e) {
        return [];
    }
}

function bewaarOngezien(lijst) {
    if (lijst.length) localStorage.setItem(profielSleutel("plakboek_ongezien"), JSON.stringify(lijst));
    else localStorage.removeItem(profielSleutel("plakboek_ongezien"));
}

function werkAlbumLantaarnBij() {
    if (!plakboekAan) return;
    const zone = document.getElementById("donatie-zone");
    if (zone) zone.classList.toggle("album-nieuw", leesOngezien().length > 0);
}

let albumTimers = [];
function wisAlbumTimers() {
    albumTimers.forEach(clearTimeout);
    albumTimers = [];
}

// Waar alles op de albumplaat staat, in procenten van het 16:9-vak (zoals de
// trofeeën in de Schatkamer). Per sterplek (links, midden = de hogere plank,
// rechts): x = midden van de console, bodem = bovenkant van de plank (de ster
// staat erop). Boek: x = midden, top en hoogte van de hele
// afbeelding (die heeft boven en onder een transparante rand). De maat van de
// ster staat in de CSS (.ps-groot .ps-ster). Lantaarn (de Terug-knop): x =
// midden, bodem = onderkant en hoogte van de vierkante afbeelding; af te
// stellen met ?afstel=aan (zie initAlbumLantaarnAfstel).
const albumIndeling = {
    plekken: {
        links:  { x: 40.0, bodem: 25.9 },
        midden: { x: 50.1, bodem: 21.2 },
        rechts: { x: 60.1, bodem: 26.0 }
    },
    boek: { x: 50.0, top: 37.1, hoogte: 40.0 },
    lantaarn: { x: 6.0, bodem: 92.0, hoogte: 18.0 }
};

// --- Doorgangen tussen de Schatkamer en de albumzaal --------------------------
// Bestaande plekken in het beeld zijn klikzones, zoals de trofeeënkasten: in de
// Schatkamer de twee smalle wandvakken met de kandelaars, in de albumzaal
// rechtsonder, het spiegelbeeld van de lantaarn (de twee uitgangen vormen een
// paar). Een klik gaat met een overgang naar de zaal in `naar`; zo kan een
// zone later ook naar een andere zaal leiden. Hoort bij het album, dus alleen
// met plakboekAan. Per zone: left, top, breedte, hoogte in procenten van het
// 16:9-vak. Af te stellen met ?plakboek=aan&afstel=aan (zie
// initDoorgangAfstel). In elke zone ademt een zacht licht uit de volgende zaal;
// bij hover of de eerste tik verschijnt het opschrift met de naam van die zaal.
// soort "rand-rechts": geen gloed in een vak, maar licht dat vanaf de
// rechterrand de zaal in valt, als door een open deur net buiten beeld; het
// opschrift staat dan in de letter en op de hoogte van "Terug" onder de
// lantaarn, gespiegeld (zie plaatsDoorgangZone).
const zaalDoorgangen = {
    schatkamer: [
        { id: "links",  naar: "album", left: 25.5, top: 14.0, breedte: 4.3, hoogte: 53.5 },
        { id: "rechts", naar: "album", left: 70.2, top: 14.0, breedte: 4.3, hoogte: 53.5 }
    ],
    album: [
        { id: "rechtsonder", naar: "schatkamer", soort: "rand-rechts", left: 84.0, top: 68.0, breedte: 16.0, hoogte: 32.0 }
    ]
};
const zaalOpschrift = { album: "Bijbelkidsalbum", schatkamer: "Schatkamer" };
const zaalNaarLabel = { album: "Naar het Bijbelkidsalbum", schatkamer: "Naar de Schatkamer" };
const ZAAL_OVERGANG_MS = 500;
let zaalOvergangBezig = false;
// Bij elke binnenkomst lichten de doorgangen één keer op, zodra de zaal
// helemaal in beeld is (na de overgang); daarna gaan ze verder met ademen.
const DOORGANG_OPGLOEI_WACHT_MS = 1000;
let doorgangOpgloeiTimer = null;
let doorgangAanwijzer = "mouse";     // pointerType van de laatste aanraking van een zone

function doorgangPositie(zaal, zone) {
    return leesAfstelPosities()[`doorgang:${zaal}:${zone.id}`] || zone;
}
function plaatsDoorgangZone(knop, pos) {
    knop.style.left   = pos.left + "%";
    knop.style.top    = pos.top + "%";
    knop.style.width  = pos.breedte + "%";
    knop.style.height = pos.hoogte + "%";
    // Rechtsonder in het album: het opschrift spiegelt "Terug" onder de
    // lantaarn (midden op 100 - x, bovenkant op de onderkant van de lantaarn).
    // Omgerekend naar procenten van de zone zelf, zodat het ook klopt na
    // verslepen of schalen.
    const opschrift = knop.querySelector(".doorgang-opschrift");
    if (opschrift && knop.classList.contains("doorgang-rand-rechts")) {
        const lantaarn = albumLantaarnPositie();
        opschrift.style.left = ((100 - lantaarn.x - pos.left) / pos.breedte * 100) + "%";
        opschrift.style.top  = ((lantaarn.bodem - pos.top) / pos.hoogte * 100) + "%";
    }
}

// Bouwt de zones in beide zalen. Zonder plakboek blijven de houders leeg en
// verborgen (hidden in de HTML): geen zones en geen licht.
function bouwDoorgangZones() {
    if (!plakboekAan) return;
    document.querySelectorAll(".doorgang-zones").forEach((houder) => {
        const zaal = houder.dataset.zaal;
        houder.innerHTML = "";
        (zaalDoorgangen[zaal] || []).forEach((zone) => {
            const knop = document.createElement("button");
            knop.type = "button";
            knop.className = "doorgang-zone" + (zone.soort ? " doorgang-" + zone.soort : "");
            knop.dataset.zone = zone.id;
            knop.setAttribute("aria-label", zaalNaarLabel[zone.naar]);
            knop.innerHTML = '<span class="doorgang-licht" aria-hidden="true"></span>' +
                '<span class="doorgang-opschrift" aria-hidden="true"></span>';
            knop.querySelector(".doorgang-opschrift").textContent = zaalOpschrift[zone.naar];
            plaatsDoorgangZone(knop, doorgangPositie(zaal, zone));
            knop.addEventListener("pointerdown", (e) => { doorgangAanwijzer = e.pointerType; });
            knop.addEventListener("click", (e) => kiesDoorgang(knop, zone.naar, e));
            houder.appendChild(knop);
        });
        houder.hidden = false;
    });
    // Een tik buiten de zones haalt een getoond opschrift weer weg.
    document.addEventListener("pointerdown", (e) => {
        if (!e.target.closest(".doorgang-zone")) wisDoorgangTik();
    });
}

// Op een aanraakscherm bestaat hover niet: de eerste tik toont het opschrift,
// de tweede gaat erdoor. Met de muis (en met het toetsenbord, detail 0) gaat
// een klik meteen naar de andere zaal.
function kiesDoorgang(knop, naar, e) {
    if (e.detail !== 0 && doorgangAanwijzer === "touch" && !knop.classList.contains("getikt")) {
        wisDoorgangTik();
        knop.classList.add("getikt");
        return;
    }
    naarAndereZaal(naar);
}
function wisDoorgangTik() {
    document.querySelectorAll(".doorgang-zone.getikt").forEach((k) => k.classList.remove("getikt"));
}

// Eén keer opgloeien in de zaal die net binnenkomt (Schatkamer of album, ook
// via de andere zaal). De klasse gaat bij binnenkomst eerst weg: bleef hij van
// een vorig bezoek staan, dan zou de animatie al meteen lopen zodra de zaal
// weer zichtbaar wordt, en daarna nog een keer. Niet bij "minder beweging".
function gloeiDoorgangenOp(schermId) {
    clearTimeout(doorgangOpgloeiTimer);
    document.querySelectorAll(".doorgang-zones.opgloeien").forEach((h) => h.classList.remove("opgloeien"));
    if (!plakboekAan || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    doorgangOpgloeiTimer = setTimeout(() => {
        const scherm = document.getElementById(schermId);
        const houder = scherm && scherm.querySelector(".doorgang-zones");
        if (!houder || scherm.style.display === "none") return;
        houder.classList.remove("opgloeien");
        void houder.offsetWidth;                 // animatie opnieuw laten beginnen
        houder.classList.add("opgloeien");
    }, DOORGANG_OPGLOEI_WACHT_MS);
}

// --- Muisaanwijzer in de zalen ----------------------------------------------
// In de Schatkamer-zaal en de albumzaal (ook met het boek open) verdwijnt de
// aanwijzer na AANWIJZER_WEG_MS zonder muisbeweging, zodat het beeld rustig
// blijft. Elke beweging haalt hem meteen terug en start de teller opnieuw.
// Buiten de zalen is hij altijd zichtbaar. Alleen met een echte muis (pointer:
// fine), niet in de afstelmodus. Klikken werkt gewoon: cursor: none verandert
// niets aan het klikken.
const AANWIJZER_WEG_MS = 3000;
let aanwijzerTimer = null;
const aanwijzerVerbergen = !afstelModus && window.matchMedia("(pointer: fine)").matches;

function inEenZaal() {
    return ["zaal-scherm", "album-scherm"].some((id) => {
        const el = document.getElementById(id);
        return el && el.style.display !== "none" && el.style.display !== "";
    });
}
// Aanwijzer tonen en, als er een zaal open is, de teller (opnieuw) starten.
function startAanwijzerTeller() {
    clearTimeout(aanwijzerTimer);
    document.body.classList.remove("aanwijzer-weg");
    if (!aanwijzerVerbergen || !inEenZaal()) return;
    aanwijzerTimer = setTimeout(() => {
        if (inEenZaal()) document.body.classList.add("aanwijzer-weg");
    }, AANWIJZER_WEG_MS);
}
// Bij het verlaten van de zalen: altijd zichtbaar, geen teller meer.
function toonAanwijzer() {
    clearTimeout(aanwijzerTimer);
    document.body.classList.remove("aanwijzer-weg");
}
if (aanwijzerVerbergen) {
    document.addEventListener("mousemove", () => {
        if (document.body.classList.contains("aanwijzer-weg") || inEenZaal()) startAanwijzerTeller();
    });
}

// Naar de andere zaal. Het beeld vervaagt in ZAAL_OVERGANG_MS; de muziek loopt
// door, want beide zalen gebruiken ZALEN_MUZIEK. De albumzaal ligt in de DOM
// boven de Schatkamer: heen faadt het album in, terug faadt het uit, met de
// Schatkamer er al onder. Daarna is de vorige zaal dicht, dus Terug
// (Schatkamer) en de lantaarn (album) gaan altijd naar het startscherm.
function naarAndereZaal(doel) {
    if (!plakboekAan || zaalOvergangBezig) return;
    zaalOvergangBezig = true;
    wisDoorgangTik();
    const album = document.getElementById("album-scherm");
    let animatie;
    if (doel === "album") {
        openAlbum();
        animatie = album.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ZAAL_OVERGANG_MS, easing: "ease-in-out" });
        animatie.onfinish = () => { verbergZaal(); zaalOvergangBezig = false; };
    } else {
        openSchatkamer();
        animatie = album.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ZAAL_OVERGANG_MS, easing: "ease-in-out", fill: "forwards" });
        animatie.onfinish = () => { verbergAlbum(); animatie.cancel(); zaalOvergangBezig = false; };
    }
}

// Afstelmodus (?plakboek=aan&afstel=aan) voor de doorgangzones van één zaal.
// Slepen = verplaatsen, Shift+slepen = grootte (rechtsonder trekken),
// pijltjes = 0,1% (Shift = 1%), + / - of scroll = hoogte, [ / ] of
// Shift+scroll = breedte. De stand wordt bewaard zoals de andere
// afstelposities; de regels om in zaalDoorgangen te plakken staan rechtsboven
// in de zaal. Een klik zonder slepen gaat nog steeds naar de andere zaal.
function initDoorgangAfstel(zaalEl, scherm, zaal) {
    const knoppen = zaalEl ? [...zaalEl.querySelectorAll(".doorgang-zone")] : [];
    if (knoppen.length === 0) return;
    zaalEl.classList.add("doorgang-afstel");
    const zones = zaalDoorgangen[zaal];
    const posities = zones.map((zone) => ({ ...doorgangPositie(zaal, zone) }));
    const STAP = 0.2;
    const info = document.createElement("div");
    info.className = "album-afstel-info doorgang-afstel-info";
    info.innerHTML = '<div class="album-afstel-regel"></div>' +
        '<div class="afstel-hint">Doorgangen: slepen = verplaatsen &middot; Shift+slepen = grootte &middot; ' +
        'pijltjes = 0,1% (Shift = 1%) &middot; + / &minus; = hoogte &middot; [ / ] = breedte</div>' +
        '<button type="button">Reset</button>';
    zaalEl.appendChild(info);
    const regel = info.querySelector(".album-afstel-regel");
    let gekozen = -1;
    let netGesleept = false;

    const r1 = (n) => n.toFixed(1);
    function toon() {
        regel.innerHTML = posities.map((p, i) =>
            `{ id: "${zones[i].id}", naar: "${zones[i].naar}", ${zones[i].soort ? `soort: "${zones[i].soort}", ` : ""}left: ${r1(p.left)}, top: ${r1(p.top)}, breedte: ${r1(p.breedte)}, hoogte: ${r1(p.hoogte)} }`
        ).join("<br>");
    }
    function zet(i) {
        const p = posities[i];
        posities[i] = { id: zones[i].id, naar: zones[i].naar, left: +p.left.toFixed(2), top: +p.top.toFixed(2),
            breedte: Math.max(1, +p.breedte.toFixed(2)), hoogte: Math.max(1, +p.hoogte.toFixed(2)) };
        const opgeslagen = leesAfstelPosities();
        opgeslagen[`doorgang:${zaal}:${zones[i].id}`] = posities[i];
        schrijfAfstelPosities(opgeslagen);
        plaatsDoorgangZone(knoppen[i], posities[i]);
        toon();
    }
    function selecteer(i) {
        gekozen = i;
        knoppen.forEach((k, j) => k.classList.toggle("afstel-geselecteerd", j === i));
    }

    info.querySelector("button").addEventListener("click", () => {
        const opgeslagen = leesAfstelPosities();
        zones.forEach((zone, i) => {
            delete opgeslagen[`doorgang:${zaal}:${zone.id}`];
            posities[i] = { ...zone };
            plaatsDoorgangZone(knoppen[i], zone);
        });
        schrijfAfstelPosities(opgeslagen);
        toon();
    });

    zaalEl.addEventListener("pointerdown", (e) => {
        if (info.contains(e.target)) return;
        const i = knoppen.findIndex((k) => k.contains(e.target));
        if (i < 0) { selecteer(-1); return; }
        e.preventDefault();
        selecteer(i);
        const r = zaalEl.getBoundingClientRect();
        const start = { ...posities[i] }, muisX = e.clientX, muisY = e.clientY, schalen = e.shiftKey;
        netGesleept = false;
        function beweeg(ev) {
            if (Math.abs(ev.clientX - muisX) + Math.abs(ev.clientY - muisY) > 3) netGesleept = true;
            const dx = (ev.clientX - muisX) / r.width * 100, dy = (ev.clientY - muisY) / r.height * 100;
            if (schalen) { posities[i].breedte = Math.max(1, start.breedte + dx); posities[i].hoogte = Math.max(1, start.hoogte + dy); }
            else { posities[i].left = start.left + dx; posities[i].top = start.top + dy; }
            plaatsDoorgangZone(knoppen[i], posities[i]);
            toon();
        }
        function los() {
            document.removeEventListener("pointermove", beweeg);
            document.removeEventListener("pointerup", los);
            if (netGesleept) zet(i);
        }
        document.addEventListener("pointermove", beweeg);
        document.addEventListener("pointerup", los);
    });
    // Na slepen niet naar de andere zaal: de klik wordt in de capture-fase al
    // tegengehouden.
    zaalEl.addEventListener("click", (e) => {
        if (netGesleept && e.target.closest(".doorgang-zone")) {
            e.stopPropagation();
            e.preventDefault();
        }
        netGesleept = false;
    }, true);

    knoppen.forEach((knop, i) => knop.addEventListener("wheel", (e) => {
        e.preventDefault();
        selecteer(i);
        if (e.shiftKey) posities[i].breedte += e.deltaY < 0 ? STAP : -STAP;
        else posities[i].hoogte += e.deltaY < 0 ? STAP : -STAP;
        zet(i);
    }, { passive: false }));

    document.addEventListener("keydown", (e) => {
        if (gekozen < 0 || scherm.style.display === "none") return;
        const p = posities[gekozen];
        const stap = e.shiftKey ? 1 : 0.1;
        let raak = true;
        if (e.key === "ArrowLeft")       p.left -= stap;
        else if (e.key === "ArrowRight") p.left += stap;
        else if (e.key === "ArrowUp")    p.top -= stap;
        else if (e.key === "ArrowDown")  p.top += stap;
        else if (e.key === "+" || e.key === "=") p.hoogte += STAP;
        else if (e.key === "-" || e.key === "_") p.hoogte -= STAP;
        else if (e.key === "]") p.breedte += STAP;
        else if (e.key === "[") p.breedte -= STAP;
        else raak = false;
        if (raak) { e.preventDefault(); zet(gekozen); }
    });
    toon();
}

// --- Plakboek, fase 3b: de pagina's in het opengeslagen boek -----------------
// Het album bestaat uit hoofdstukken: een id, een titel en een geordende rij
// plaatjes { id, naam, breed }. breed is het pad (vanaf images/album/) van het
// beeld: een 16:9-webp in images/album/plaatjes-breed/ (kwaliteit 82, de maat
// van de bron, meestal 1672 × 941). Het venster toont dat bestand, het boek de
// kleine versie met dezelfde naam uit plaatjes-breed-klein/ (640 × 360,
// gemaakt door tools/album-klein.py); zie albumBeeld. De bron van elk plaatje
// staat buiten de repo, als png onder dezelfde naam (kladblok/album-hernoemlijst.md).
// Elk plaatje heeft breed; de vierkante plaatjes van vroeger zijn weg. albumBeeld
// valt nog terug op bestand (een vierkant webp, bijgesneden met object-fit:
// cover) als een plaatje geen breed heeft, maar dat komt nu niet meer voor.
// Optioneel per plaatje: bijbelplaats en tekst (alinea's gescheiden door een
// lege regel, dus "\n\n"). Die staan in het venster onder het grote plaatje
// (openAlbumVenster); zonder tekst staat daar alleen de naam.
// De dubbele pagina's rekent de game zelf uit (albumDubbelePaginas): elk
// hoofdstuk begint op een nieuwe dubbele pagina, met 2 kolommen × 3 rijen
// vakken per pagina, dus 12 per dubbele pagina (eerst de linkerpagina, per rij
// van links naar rechts). Past een hoofdstuk niet, dan loopt het door op de volgende dubbele
// pagina, met dezelfde titel. Een hoofdstuk zonder plaatjes wordt overgeslagen.
// Een paar met hetzelfde BO-nummer (-01 en -02) staat direct na elkaar op een
// even plek, zodat het samen één rij vult (bewaakt door
// controleer-consistentie.py). De bestanden vallen onder de albumteller
// (ALBUM_VERSIE). Een nieuw plaatje = een regel hier, geen nieuwe HTML of CSS.
const ALBUM_VERSIE = 6;
const albumHoofdstukken = [
    {
        id: "dieren",
        titel: "De dieren van de Bijbel",
        plaatjes: [
            { id: "os-en-ezel", naam: "De os en de ezel", breed: "plaatjes-breed/os-en-ezel.webp" },
            { id: "duif-bij-de-doop", naam: "De duif bij de doop", breed: "plaatjes-breed/duif-bij-de-doop.webp" },
            { id: "lam-van-god", naam: "Het Lam van God", breed: "plaatjes-breed/lam-van-god.webp" },
            { id: "ezelsveulen", naam: "Het ezelsveulen", breed: "plaatjes-breed/ezelsveulen.webp" },
            { id: "leeuw-van-juda", naam: "De leeuw van Juda", breed: "plaatjes-breed/leeuw-van-juda.webp" }
        ]
    },
    {
        id: "op-het-land",
        titel: "Op het land",
        plaatjes: [
            { id: "bo-006-01", naam: "De ploeg", breed: "plaatjes-breed/bo-006-01-ploeg-voorwerp.webp" },
            { id: "bo-006-02", naam: "Ploegen met ossen", breed: "plaatjes-breed/bo-006-02-ploeg-in-gebruik.webp" },
            { id: "bo-007-01", naam: "Aren lezen", breed: "plaatjes-breed/bo-007-01-aren-lezen-overzicht.webp" },
            { id: "bo-007-02", naam: "Aren lezen van dichtbij", breed: "plaatjes-breed/bo-007-02-aren-lezen-closeup.webp" },
            { id: "bo-016-01", naam: "Een olijftak enten", breed: "plaatjes-breed/bo-016-01-wilde-olijftak-enten.webp" }
        ]
    },
    {
        id: "in-huis",
        titel: "In huis",
        plaatjes: [
            { id: "bo-011-02", naam: "De vijzel", breed: "plaatjes-breed/bo-011-02-vijzel-in-gebruik.webp" }
        ]
    },
    {
        id: "herders-en-vissers",
        titel: "Herders en vissers",
        plaatjes: [
            { id: "bo-057-01", naam: "De schaapskooi", breed: "plaatjes-breed/bo-057-01-schaapskooi-overzicht.webp" },
            { id: "bo-057-02", naam: "De herder bij de schaapskooi", breed: "plaatjes-breed/bo-057-02-schaapskooi-in-gebruik.webp" }
        ]
    },
    {
        id: "strijders-en-wapens",
        titel: "Strijders en wapens",
        plaatjes: [
            { id: "bo-036-01", naam: "De slinger van David", breed: "plaatjes-breed/bo-036-01-slinger-voorwerp.webp" },
            { id: "bo-036-02", naam: "Werpen met de slinger", breed: "plaatjes-breed/bo-036-02-slinger-in-gebruik.webp" },
            { id: "bo-040-01", naam: "De oorlogsolifant", breed: "plaatjes-breed/bo-040-01-oorlogsolifant.webp" }
        ]
    },
    {
        id: "vakmensen-en-handel",
        titel: "Vakmensen en handel",
        plaatjes: []
    },
    {
        id: "feesten-en-gebruiken",
        titel: "Feesten en gebruiken",
        plaatjes: [
            { id: "bo-032-01", naam: "De loofhut", breed: "plaatjes-breed/bo-032-01-loofhut-voorwerp.webp" },
            { id: "bo-032-02", naam: "Feest in de loofhut", breed: "plaatjes-breed/bo-032-02-loofhut-in-gebruik.webp" },
            { id: "bo-037-01", naam: "De sandaal bij de stadspoort", breed: "plaatjes-breed/bo-037-01-sandaal-uittrekken.webp" }
        ]
    },
    {
        id: "priesters-en-eredienst",
        titel: "De priesters en de eredienst",
        plaatjes: [
            { id: "bo-023-01", naam: "De tentpinnen", breed: "plaatjes-breed/bo-023-01-tentpinnen.webp" },
            { id: "bo-026-01", naam: "De hogepriester", breed: "plaatjes-breed/bo-026-01-hogepriester.webp" },
            { id: "bo-022-01", naam: "Reukwerk maken", breed: "plaatjes-breed/bo-022-01-reukwerk-bereiden.webp" },
            { id: "bo-022-02", naam: "Reukwerk op het gouden altaar", breed: "plaatjes-breed/bo-022-02-reukwerk-in-gebruik.webp" },
            { id: "bo-042-01", naam: "De lier en de harp", breed: "plaatjes-breed/bo-042-01-lier-en-harp-voorwerp.webp" },
            { id: "bo-042-02", naam: "Spelen op de lier", breed: "plaatjes-breed/bo-042-02-lier-in-gebruik.webp" }
        ]
    },
    {
        id: "van-pasen-tot-de-hemel",
        titel: "Van Pasen tot de hemel",
        plaatjes: [
            { id: "bo-021-01", naam: "Kostbare nardusolie", breed: "plaatjes-breed/bo-021-01-nardusolie-voorwerp.webp" },
            { id: "bo-054-01", naam: "Het graf met de rolsteen", breed: "plaatjes-breed/bo-054-01-rotsgraf.webp" }
        ]
    }
];

// Eén raster voor elke dubbele pagina, in procenten van het 16:9-vak (gemeten
// op boek-open.webp). Titel: x = midden, top = bovenkant van de tekst; hij
// staat op elke dubbele pagina op dezelfde plek. Vakken: 16:9, per pagina twee
// kolommen, per rij van links naar rechts; x = midden, top = bovenkant van het
// vak. maat = breedte van een vak, voor alle vakken gelijk; omdat het boek ook
// 16:9 is, is een vak in % van de hoogte even hoog als het in % van de breedte
// breed is. De naam staat onder het vak. Indeling: 2 kolommen × 3 rijen per
// pagina (gekozen boven 2 × 2 met grotere vakken). Nummers: het
// bladzijdenummer onderaan elke pagina, in een eigen rij midden boven het
// blauwe ruitje van de onderste sierlijst, tussen de namen van de onderste rij
// en het ruitje; x = midden, top = bovenkant van het cijfer. Hoekjes: de
// gouden bladerhoekjes op de papierhoeken (linksonder = vorige, rechtsonder =
// volgende); x en top = midden, maat = breedte. Titel, vakken en nummers zijn
// af te stellen met ?afstel=aan (zie initAlbumPaginaAfstel).
const albumRaster = {
    titel: { x: 29.2, top: 15.9 },
    maat: 11.5,
    vakken: {
        links: [
            { x: 22.2, top: 24.3 }, { x: 36.2, top: 24.3 },
            { x: 22.2, top: 42.8 }, { x: 36.2, top: 42.8 },
            { x: 22.2, top: 61.3 }, { x: 36.2, top: 61.3 }
        ],
        rechts: [
            { x: 63.8, top: 24.3 }, { x: 77.8, top: 24.3 },
            { x: 63.8, top: 42.8 }, { x: 77.8, top: 42.8 },
            { x: 63.8, top: 61.3 }, { x: 77.8, top: 61.3 }
        ]
    },
    nummers: {
        links:  { x: 28.9, top: 78.1 },
        rechts: { x: 71.1, top: 78.1 }
    },
    hoekjes: {
        vorige:   { x: 10.3, top: 84.9 },
        volgende: { x: 89.7, top: 84.9 },
        maat: 2.8
    }
};
// De vakken in vulvolgorde, als data-deel: links-0 … links-5, rechts-0 … rechts-5.
const albumVakDelen = ["links", "rechts"].flatMap((kant) =>
    albumRaster.vakken[kant].map((_, i) => `${kant}-${i}`));
const ALBUM_VAKKEN_PER_DUBBELE_PAGINA = albumVakDelen.length;

// [{ hoofdstuk, plaatjes }] per dubbele pagina, in volgorde.
function albumDubbelePaginas(hoofdstukken = albumHoofdstukken) {
    const uit = [];
    hoofdstukken.forEach((hoofdstuk) => {
        for (let i = 0; i < hoofdstuk.plaatjes.length; i += ALBUM_VAKKEN_PER_DUBBELE_PAGINA) {
            uit.push({ hoofdstuk, plaatjes: hoofdstuk.plaatjes.slice(i, i + ALBUM_VAKKEN_PER_DUBBELE_PAGINA) });
        }
    });
    return uit;
}
const albumPaginas = albumDubbelePaginas();
let albumPaginaNu = 0;

// Testvlag ?album=alles (naast ?plakboek=aan): alle plaatjes tellen als
// gewonnen, alleen voor de weergave. Er wordt niets opgeslagen.
const albumAlles = plakboekAan && new URLSearchParams(window.location.search).get("album") === "alles";

// Gewonnen plaatjes per speler: speler_<id>_plakboek_plaatjes, een JSON-lijst
// van plaatje-id's. Het omzetten van het tegoed in plaatjes komt later.
function leesGewonnenPlaatjes() {
    try {
        const lijst = JSON.parse(localStorage.getItem(profielSleutel("plakboek_plaatjes")));
        return new Set(Array.isArray(lijst) ? lijst : []);
    } catch (e) {
        return new Set();
    }
}

// Een opgeslagen afstelpositie (album:raster:<deel>) overrulet het raster,
// net als bij de lantaarn. deel = "titel", een vak ("links-0" … "rechts-5")
// of een bladzijdenummer ("nummer-links", "nummer-rechts").
function albumRasterPositie(deel) {
    let basis;
    if (deel === "titel") basis = albumRaster.titel;
    else if (deel.startsWith("nummer-")) basis = albumRaster.nummers[deel.slice(7)];
    else {
        const [kant, i] = deel.split("-");
        basis = albumRaster.vakken[kant][+i];
    }
    return { ...basis, ...(leesAfstelPosities()[`album:raster:${deel}`] || {}) };
}
function albumRasterMaat() {
    const opgeslagen = leesAfstelPosities()["album:raster:maat"];
    return opgeslagen ? opgeslagen.maat : albumRaster.maat;
}

// Het beeld van een plaatje: het brede beeld (16:9) als het er is, anders
// het vierkante bestand (bijgesneden met object-fit: cover).
// groot = het venster (plaatjes-breed/), anders het boek: de kleine versie met
// dezelfde naam in plaatjes-breed-klein/ (tools/album-klein.py).
function albumBeeld(plaatje, groot) {
    const pad = !plaatje.breed ? plaatje.bestand
        : groot ? plaatje.breed : plaatje.breed.replace(/^plaatjes-breed\//, "plaatjes-breed-klein/");
    return `images/album/${pad}?v=${ALBUM_VERSIE}`;
}

function plaatsAlbumPaginaDeel(el, pos) {
    el.style.setProperty("--x", pos.x + "%");
    el.style.setProperty("--top", pos.top + "%");
}

// Bouwt de titel, de vakken en de bladzijdenummers van de huidige dubbele
// pagina in #album-pagina en zet de bladerhoekjes. Gewonnen: het plaatje
// (data-src, geladen bij het openen van het album of bij het bladeren) met de
// naam eronder. Niet gewonnen: alleen de gouden omlijning, zonder naam; de
// naam komt pas samen met het plaatje. In de afstelmodus krijgen de vrije
// vakken een stippelkader met hun deel als naam, zodat het hele raster af te
// stellen is. Bladzijdenummers: links 2n + 1, rechts 2n + 2 (n = de dubbele
// pagina, vanaf 0), ook op een pagina zonder plaatjes.
function bouwAlbumPagina() {
    const houder = document.getElementById("album-pagina");
    const pagina = albumPaginas[albumPaginaNu];
    if (!houder || !pagina) return;
    const gewonnen = albumAlles ? null : leesGewonnenPlaatjes();
    houder.innerHTML = "";
    houder.style.setProperty("--maat", albumRasterMaat() + "%");

    const titel = document.createElement("div");
    titel.className = "album-pagina-titel";
    titel.dataset.deel = "titel";
    titel.innerHTML = '<span class="album-pagina-titel-tekst"></span>' +
        '<span class="album-pagina-sier" aria-hidden="true"></span>';
    titel.firstElementChild.textContent = pagina.hoofdstuk.titel;
    // Een lange titel krimpt (vanaf 25 tekens), zodat hij binnen de sierlijst
    // blijft. Geteld en niet gemeten: bij het openen van het album is het
    // scherm tijdens het opbouwen nog verborgen.
    titel.style.setProperty("--titel-schaal", Math.min(1, 25 / pagina.hoofdstuk.titel.length).toFixed(3));
    plaatsAlbumPaginaDeel(titel, albumRasterPositie("titel"));
    houder.appendChild(titel);

    albumVakDelen.forEach((deel, i) => {
        const plaatje = pagina.plaatjes[i];
        if (!plaatje && !afstelModus) return;
        const vak = document.createElement("figure");
        vak.dataset.deel = deel;
        const kader = document.createElement("div");
        kader.className = "album-vak-kader";
        const naam = document.createElement("figcaption");
        naam.className = "album-vak-naam";
        let toonNaam = true;
        if (plaatje) {
            const heeft = !gewonnen || gewonnen.has(plaatje.id);
            vak.className = "album-vak" + (heeft ? " album-vak-gewonnen" : "");
            if (heeft) {
                const img = document.createElement("img");
                img.dataset.src = albumBeeld(plaatje, false);
                img.alt = plaatje.naam;
                img.draggable = false;
                kader.appendChild(img);
                // Klikken of Enter: het plaatje groot (openAlbumVenster). Niet
                // in de afstelmodus, daar is het vak sleepbaar.
                if (!afstelModus) {
                    vak.classList.add("album-vak-klikbaar");
                    vak.tabIndex = 0;
                    vak.setAttribute("role", "button");
                    vak.setAttribute("aria-label", `${plaatje.naam}, groot bekijken`);
                    vak.setAttribute("onclick", "openAlbumVenster(this)");
                    vak.setAttribute("onkeydown", "if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openAlbumVenster(this); }");
                }
            }
            naam.textContent = plaatje.naam;
            toonNaam = heeft;
        } else {
            vak.className = "album-vak album-vak-vrij";
            naam.textContent = deel;
        }
        vak.append(kader);
        if (toonNaam) vak.append(naam);
        plaatsAlbumPaginaDeel(vak, albumRasterPositie(deel));
        houder.appendChild(vak);
    });

    ["links", "rechts"].forEach((kant, i) => {
        const nummer = document.createElement("div");
        nummer.className = "album-pagina-nummer";
        nummer.dataset.deel = `nummer-${kant}`;
        nummer.textContent = 2 * albumPaginaNu + i + 1;
        plaatsAlbumPaginaDeel(nummer, albumRasterPositie(`nummer-${kant}`));
        houder.appendChild(nummer);
    });

    const hoekjes = albumRaster.hoekjes;
    [["vorige", albumPaginaNu > 0], ["volgende", albumPaginaNu < albumPaginas.length - 1]].forEach(([naam, zichtbaar]) => {
        const knop = document.querySelector(`#album-scherm .album-hoekje-${naam}`);
        if (!knop) return;
        knop.hidden = !zichtbaar;
        plaatsAlbumPaginaDeel(knop, hoekjes[naam]);
        knop.style.setProperty("--maat", hoekjes.maat + "%");
    });
}

// Bladeren: richting +1 = volgende, -1 = vorige dubbele pagina. De pagina
// vervaagt kort, wordt opnieuw opgebouwd en komt terug zodra de nieuwe
// plaatjes gedecodeerd zijn. Alleen met het boek open, en niet tijdens een
// overgang.
let albumBladert = false;
function bladerAlbum(richting) {
    const doel = albumPaginaNu + richting;
    const houder = document.getElementById("album-pagina");
    if (!plakboekAan || !houder || albumBladert || albumBoekStand !== "open") return;
    if (doel < 0 || doel >= albumPaginas.length) return;
    albumBladert = true;
    const uit = houder.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: "ease-in", fill: "forwards" });
    uit.finished.then(() => {
        albumPaginaNu = doel;
        bouwAlbumPagina();
        const beelden = [...houder.querySelectorAll("img[data-src]")];
        beelden.forEach((img) => { img.src = img.dataset.src; });
        return Promise.all(beelden.map((img) => (img.decode ? img.decode().catch(() => {}) : null)));
    }).catch(() => {}).then(() => {
        uit.cancel();
        const terug = houder.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
        return terug.finished;
    }).catch(() => {}).then(() => { albumBladert = false; });
}

// Pijltjestoetsen en vegen (touch). In de afstelmodus gaan de pijltjes naar
// het geselecteerde deel (initAlbumPaginaAfstel), niet naar het bladeren.
document.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const scherm = document.getElementById("album-scherm");
    if (!plakboekAan || !scherm || scherm.style.display === "none" || albumBoekStand !== "open") return;
    if (albumVensterOpen()) return;      // dan scrollen de pijltjes het venster
    if (document.querySelector("#album-pagina .afstel-geselecteerd")) return;
    e.preventDefault();
    bladerAlbum(e.key === "ArrowRight" ? 1 : -1);
});
(function () {
    const zaal = document.querySelector("#album-scherm .album-zaal");
    if (!zaal) return;
    let start = null;
    zaal.addEventListener("touchstart", (e) => {
        start = e.touches.length === 1 && albumBoekStand === "open"
            ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    }, { passive: true });
    zaal.addEventListener("touchend", (e) => {
        if (!start || e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - start.x;
        const dy = e.changedTouches[0].clientY - start.y;
        start = null;
        if (Math.abs(dx) < zaal.clientWidth * 0.05 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        bladerAlbum(dx < 0 ? 1 : -1);      // naar links vegen = volgende
    });
})();

// Het plaatje groot: klikken (of Enter) op een gewonnen plaatje in het open
// boek opent #album-venster, een eigen venster over de albumzaal naar het
// voorbeeld van het avatar-detailvenster (openAvatarDetail). Het brede beeld
// (albumBeeld, groot) bedekt het hele scherm: .album-venster-doek is 16:9 en
// zo groot dat het scherm vol is, dus op een smaller scherm valt iets van de
// zijkanten weg. Naam, bijbelplaats en tekst staan eronder en komen pas bij
// scrollen in beeld. In het doek ligt eerst de kleine versie uit het boek (al
// geladen); de grote komt erover zodra hij geladen is.
// Openen en sluiten: het doek groeit vanuit zijn vak in het boek uit tot het
// volle scherm en krimpt bij sluiten terug (albumVensterOvergang, ~0,4 s, alleen
// transform en opacity). Met prefers-reduced-motion verschijnt het gewoon.
// Sluiten: het kruisje, Escape, een klik naast het beeld (klikInAlbumVenster)
// of de terug-knop (via een eigen stap in de geschiedenis). Het boek blijft op
// dezelfde pagina en de focus gaat terug naar het vak.
//
// Later komt er een optioneel veld animatie (een video-URL) bij, ook in het
// brede formaat: die speelt dan bij het openen in het doek, op de plek van het
// brede beeld (ook object-fit: cover), en eindigt op het stilstaande beeld.
// Dat is nog niet gebouwd.
let albumVensterVak = null;          // het vak waar het venster vandaan kwam
let albumVensterStap = false;        // openen zette een stap in de geschiedenis
let albumVensterTerug = false;       // de history.back() van het sluiten loopt nog
let albumVensterSluit = false;       // de krimpbeweging van het sluiten loopt
let albumVensterBewegingen = [];

function albumVensterOpen() {
    const venster = document.getElementById("album-venster");
    return !!(venster && venster.style.display && venster.style.display !== "none");
}

// De groei (open = true) of krimp van het doek tussen het vak in het boek en
// het volle scherm, met de donkere achtergrond, het kruisje en het pijltje
// die in- of uitfaden. Geeft een Promise die klaar is als de beweging af is.
function albumVensterOvergang(open, vak) {
    albumVensterBewegingen.forEach((a) => a.cancel());
    albumVensterBewegingen = [];
    const venster = document.getElementById("album-venster");
    const kader = vak && vak.isConnected && vak.querySelector(".album-vak-kader");
    if (!kader || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
    const doek = venster.querySelector(".album-venster-doek");
    const van = kader.getBoundingClientRect(), naar = doek.getBoundingClientRect();
    const klein = `translate(${van.left + van.width / 2 - (naar.left + naar.width / 2)}px, ` +
        `${van.top + van.height / 2 - (naar.top + naar.height / 2)}px) scale(${van.width / naar.width})`;
    const opties = { duration: 400, easing: "cubic-bezier(0.25, 0.8, 0.25, 1)", fill: "forwards" };
    const groei = [{ transform: klein }, { transform: "none" }];
    const fade = [{ opacity: 0 }, { opacity: 1 }];
    if (!open) { groei.reverse(); fade.reverse(); }
    albumVensterBewegingen = [
        doek.animate(groei, opties),
        ...venster.querySelectorAll(".album-venster-achter, .album-venster-sluit, .album-venster-pijl")
    ].map((x) => (x instanceof Animation ? x : x.animate(fade, opties)));
    return Promise.all(albumVensterBewegingen.map((a) => a.finished)).catch(() => {});
}

function openAlbumVenster(vak) {
    const venster = document.getElementById("album-venster");
    const pagina = albumPaginas[albumPaginaNu];
    const plaatje = pagina && pagina.plaatjes[albumVakDelen.indexOf(vak.dataset.deel)];
    if (!venster || !plaatje || albumBoekStand !== "open" || albumBladert || albumVensterOpen()) return;
    albumVensterVak = vak;

    venster.querySelector(".album-venster-klein").src = albumBeeld(plaatje, false);
    const groot = document.getElementById("album-venster-plaatje");
    venster.classList.remove("groot-geladen");
    groot.onload = () => venster.classList.add("groot-geladen");
    groot.alt = plaatje.naam;
    groot.src = albumBeeld(plaatje, true);
    if (groot.complete && groot.naturalWidth) venster.classList.add("groot-geladen");
    document.getElementById("album-venster-naam").textContent = plaatje.naam;
    const plaats = document.getElementById("album-venster-plaats");
    plaats.textContent = plaatje.bijbelplaats || "";
    plaats.hidden = !plaatje.bijbelplaats;
    const tekst = document.getElementById("album-venster-tekst");
    tekst.innerHTML = "";
    (plaatje.tekst || "").split(/\n\s*\n/).map((a) => a.trim()).filter(Boolean).forEach((alinea) => {
        const p = document.createElement("p");
        p.textContent = alinea;
        tekst.appendChild(p);
    });
    tekst.hidden = !tekst.childElementCount;
    // Het pijltje onderaan staat er alleen als er onder de naam nog iets staat.
    venster.classList.toggle("met-toelichting", !plaats.hidden || !tekst.hidden);
    venster.classList.remove("gescrold");

    venster.style.display = "block";
    venster.scrollTop = 0;
    venster.focus();                 // anders scrollen de pijltjestoetsen niets
    albumVensterOvergang(true, vak).then(() => {
        if (!albumVensterSluit) { albumVensterBewegingen.forEach((a) => a.cancel()); albumVensterBewegingen = []; }
    });
    // Een eigen stap in de geschiedenis, zodat de terug-knop van de tablet het
    // venster sluit in plaats van de pagina te verlaten. Niet als de
    // history.back() van het vorige sluiten nog loopt: die zou anders deze
    // nieuwe stap wegnemen.
    if (!albumVensterTerug) {
        try {
            history.pushState({ albumVenster: true }, "");
            albumVensterStap = true;
        } catch (e) {}
    }
}

// Een klik naast het beeld sluit het venster: op de donkere achtergrond onder
// de tekst. Het beeld zelf, de tekst en het kruisje sluiten niet; een klik op
// het beeld doet bewust niets (later: de animatie opnieuw afspelen).
function klikInAlbumVenster(e) {
    if (e.target.closest(".album-venster-doek, .album-venster-tekstdeel, .album-venster-sluit")) return;
    sluitAlbumVenster();
}

// viaGeschiedenis: de terug-knop sloot het venster, de stap is dan al weg.
// Het doek krimpt terug naar zijn vak; daarvoor eerst terug naar boven, zodat
// het hele beeld weer in beeld is.
function sluitAlbumVenster(viaGeschiedenis = false) {
    const venster = document.getElementById("album-venster");
    if (!venster || !albumVensterOpen() || albumVensterSluit) return;
    if (albumVensterStap && !viaGeschiedenis) {
        albumVensterTerug = true;
        history.back();
    }
    albumVensterStap = false;
    const vak = albumVensterVak;
    albumVensterVak = null;
    albumVensterSluit = true;
    albumVensterBewegingen.forEach((a) => a.cancel());
    venster.scrollTop = 0;
    albumVensterOvergang(false, vak).then(() => {
        venster.style.display = "none";
        albumVensterBewegingen.forEach((a) => a.cancel());
        albumVensterBewegingen = [];
        albumVensterSluit = false;
        if (vak && vak.isConnected) vak.focus();
    });
}

(function () {
    const venster = document.getElementById("album-venster");
    if (!venster) return;
    venster.addEventListener("scroll", () => {
        if (venster.scrollTop > 0) venster.classList.add("gescrold");
    }, { passive: true });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && albumVensterOpen()) sluitAlbumVenster();
    });
    window.addEventListener("popstate", () => {
        if (albumVensterTerug) { albumVensterTerug = false; return; }
        if (albumVensterOpen()) sluitAlbumVenster(true);
    });
})();

// Afstelmodus (?afstel=aan) voor het raster in het opengeslagen boek, zoals de
// lantaarn: slepen = verplaatsen (de titel, één vak of een nummer), pijltjes = 0,1%
// (Shift = 1%), + / - of scroll = maat van alle vakken samen. Het raster geldt
// voor elke dubbele pagina; de vrije vakken staan er met een stippelkader bij.
// Rechtsonder staat het hele raster om in albumRaster te plakken. Het paneel
// is alleen zichtbaar met het boek open.
function initAlbumPaginaAfstel() {
    const zaal = document.querySelector("#album-scherm .album-zaal");
    const houder = document.getElementById("album-pagina");
    if (!zaal || !houder) return;
    const scherm = document.getElementById("album-scherm");
    const MAAT_STAP = 0.1;
    const info = document.createElement("div");
    info.className = "album-afstel-info album-pagina-afstel";
    info.innerHTML = '<div class="album-afstel-regel">Klik de titel, een vak of een nummer om te selecteren.</div>' +
        '<pre class="album-afstel-raster"></pre>' +
        '<div class="afstel-hint">Slepen = verplaatsen &middot; pijltjes = 0,1% ' +
        '(Shift = 1%) &middot; + / &minus; of scroll = maat van alle vakken</div>' +
        '<button type="button">Reset het raster</button>';
    zaal.appendChild(info);
    const regel = info.querySelector(".album-afstel-regel");
    const rasterVak = info.querySelector(".album-afstel-raster");
    let sel = null;      // het geselecteerde element
    let pos = null;      // zijn positie (raster + override)

    const getal = (n) => n.toFixed(1);
    const punt = (p) => `{ x: ${getal(p.x)}, top: ${getal(p.top)} }`;
    function toonRaster() {
        const kant = (k) => {
            const rijen = [];
            for (let i = 0; i < albumRaster.vakken[k].length; i += 2) {
                rijen.push("            " + punt(albumRasterPositie(`${k}-${i}`)) + ", " +
                    punt(albumRasterPositie(`${k}-${i + 1}`)));
            }
            return rijen.join(",\n");
        };
        rasterVak.textContent =
            `    titel: ${punt(albumRasterPositie("titel"))},\n` +
            `    maat: ${getal(albumRasterMaat())},\n` +
            `    vakken: {\n        links: [\n${kant("links")}\n        ],\n` +
            `        rechts: [\n${kant("rechts")}\n        ]\n    },\n` +
            `    nummers: {\n        links:  ${punt(albumRasterPositie("nummer-links"))},\n` +
            `        rechts: ${punt(albumRasterPositie("nummer-rechts"))}\n    },`;
    }
    function toon() {
        regel.textContent = sel ? `${sel.dataset.deel}: ${punt(pos)}` : "Klik de titel, een vak of een nummer om te selecteren.";
        toonRaster();
    }
    function zet() {
        const opslag = { x: +pos.x.toFixed(2), top: +pos.top.toFixed(2) };
        Object.assign(pos, opslag);
        const opgeslagen = leesAfstelPosities();
        opgeslagen[`album:raster:${sel.dataset.deel}`] = opslag;
        schrijfAfstelPosities(opgeslagen);
        plaatsAlbumPaginaDeel(sel, pos);
        toon();
    }
    function zetMaat(stap) {
        const maat = Math.max(1, +(albumRasterMaat() + stap).toFixed(2));
        const opgeslagen = leesAfstelPosities();
        opgeslagen["album:raster:maat"] = { maat };
        schrijfAfstelPosities(opgeslagen);
        houder.style.setProperty("--maat", maat + "%");
        toon();
    }
    function selecteer(el) {
        if (sel) sel.classList.remove("afstel-geselecteerd");
        sel = el;
        pos = el ? albumRasterPositie(el.dataset.deel) : null;
        if (sel) sel.classList.add("afstel-geselecteerd");
        toon();
    }

    info.querySelector("button").addEventListener("click", () => {
        const opgeslagen = leesAfstelPosities();
        Object.keys(opgeslagen).forEach((k) => {
            if (k.startsWith("album:raster:")) delete opgeslagen[k];
        });
        schrijfAfstelPosities(opgeslagen);
        selecteer(null);
        bouwAlbumPagina();
        houder.querySelectorAll("img[data-src]").forEach((img) => { img.src = img.dataset.src; });
        regel.textContent = "Gereset naar albumRaster.";
    });

    // bouwAlbumPagina vervangt de elementen bij elk openen en bladeren; daarom
    // delegatie, en zoekt de selectie na het bladeren haar deel opnieuw op.
    new MutationObserver(() => {
        if (sel && !sel.isConnected) {
            const nieuw = houder.querySelector(`[data-deel="${sel.dataset.deel}"]`);
            sel = null;
            selecteer(nieuw);
        }
    }).observe(houder, { childList: true });

    zaal.addEventListener("pointerdown", (e) => {
        if (info.contains(e.target) || !zaal.classList.contains("boek-open")) return;
        if (e.target.closest(".album-hoekje")) return;
        const el = e.target.closest("#album-pagina [data-deel]");
        if (!el) { selecteer(null); return; }
        e.preventDefault();
        selecteer(el);
        const r = zaal.getBoundingClientRect();
        const start = { x: pos.x, top: pos.top }, muisX = e.clientX, muisY = e.clientY;
        let gesleept = false;
        function beweeg(ev) {
            gesleept = true;
            pos.x = start.x + (ev.clientX - muisX) / r.width * 100;
            pos.top = start.top + (ev.clientY - muisY) / r.height * 100;
            plaatsAlbumPaginaDeel(sel, pos);
            toon();
        }
        function los() {
            document.removeEventListener("pointermove", beweeg);
            document.removeEventListener("pointerup", los);
            if (gesleept) zet();
        }
        document.addEventListener("pointermove", beweeg);
        document.addEventListener("pointerup", los);
    });

    houder.addEventListener("wheel", (e) => {
        const el = e.target.closest("[data-deel]");
        if (!el || !albumVakDelen.includes(el.dataset.deel)) return;
        e.preventDefault();
        if (el !== sel) selecteer(el);
        zetMaat(e.deltaY < 0 ? MAAT_STAP : -MAAT_STAP);
    }, { passive: false });

    // Zolang het album open is, zijn de toetsen van het album: de handlers van
    // de Schatkamer-afstelling (later geregistreerd) krijgen ze dan niet, zodat
    // een daar nog geselecteerde trofee niet onzichtbaar meeschuift.
    document.addEventListener("keydown", (e) => {
        if (scherm.style.display !== "none") e.stopImmediatePropagation();
        if (!sel || !sel.isConnected || scherm.style.display === "none" || !zaal.classList.contains("boek-open")) return;
        const stap = e.shiftKey ? 1 : 0.1;
        const vak = albumVakDelen.includes(sel.dataset.deel);
        let raak = true;
        if (e.key === "ArrowLeft")       pos.x -= stap;
        else if (e.key === "ArrowRight") pos.x += stap;
        else if (e.key === "ArrowUp")    pos.top -= stap;
        else if (e.key === "ArrowDown")  pos.top += stap;
        else if (vak && (e.key === "+" || e.key === "=")) { e.preventDefault(); zetMaat(MAAT_STAP); return; }
        else if (vak && (e.key === "-" || e.key === "_")) { e.preventDefault(); zetMaat(-MAAT_STAP); return; }
        else raak = false;
        if (raak) { e.preventDefault(); zet(); }
    });
    toon();
}

// Zet de posities uit albumIndeling als CSS-variabelen op de plekken en het boek.
function plaatsAlbumIndeling(rij) {
    rij.querySelectorAll(".ps-plek").forEach((plek) => {
        const naam = plakboekPlekken.find((n) => plek.classList.contains(`ps-${n}`));
        const p = albumIndeling.plekken[naam];
        if (!p) return;
        plek.style.setProperty("--x", p.x + "%");
        plek.style.setProperty("--bodem", p.bodem + "%");
    });
    document.querySelectorAll("#album-scherm img[data-src]").forEach((img) => {
        if (!img.getAttribute("src")) img.src = img.dataset.src;
    });
    const boek = document.querySelector("#album-scherm .album-boek");
    if (boek) {
        boek.style.setProperty("--x", albumIndeling.boek.x + "%");
        boek.style.setProperty("--top", albumIndeling.boek.top + "%");
        boek.style.setProperty("--hoogte", albumIndeling.boek.hoogte + "%");
    }
    plaatsAlbumLantaarn();
}

// De lantaarn volgt albumIndeling.lantaarn; een opgeslagen afstelpositie
// overrulet die, net als bij de trofeeën in de Schatkamer.
function albumLantaarnPositie() {
    return leesAfstelPosities()["album:lantaarn"] || albumIndeling.lantaarn;
}

function plaatsAlbumLantaarn() {
    const lantaarn = document.querySelector("#album-scherm .album-lantaarn");
    if (!lantaarn) return;
    const pos = albumLantaarnPositie();
    lantaarn.style.setProperty("--x", pos.x + "%");
    lantaarn.style.setProperty("--bodem", pos.bodem + "%");
    lantaarn.style.setProperty("--hoogte", pos.hoogte + "%");
}

// Afstelmodus (?afstel=aan) voor de lantaarn in de albumzaal. Slepen =
// verplaatsen, pijltjes = 0,1% (Shift = 1%), + / - of scroll = grootte. De
// stand wordt bewaard zoals de Schatkamer-posities en staat rechtsonder in de
// zaal als regel om in albumIndeling te plakken. Een klik zonder slepen is
// nog steeds Terug.
function initAlbumLantaarnAfstel() {
    const zaal = document.querySelector("#album-scherm .album-zaal");
    const lantaarn = zaal && zaal.querySelector(".album-lantaarn");
    if (!lantaarn) return;
    zaal.classList.add("afstel");
    const scherm = document.getElementById("album-scherm");
    const SCHAAL_STAP = 0.2;
    const info = document.createElement("div");
    info.className = "album-afstel-info";
    info.innerHTML = '<div class="album-afstel-regel"></div>' +
        '<div class="afstel-hint">Slepen = verplaatsen &middot; pijltjes = 0,1% ' +
        '(Shift = 1%) &middot; + / &minus; of scroll = grootte</div>' +
        '<button type="button">Reset</button>';
    zaal.appendChild(info);
    const regel = info.querySelector(".album-afstel-regel");
    let pos = { ...albumLantaarnPositie() };
    let geselecteerd = false;
    let netGesleept = false;

    function toon() {
        regel.textContent = `lantaarn: { x: ${pos.x.toFixed(1)}, bodem: ${pos.bodem.toFixed(1)}, hoogte: ${pos.hoogte.toFixed(1)} }`;
    }
    function zet() {
        pos = { x: +pos.x.toFixed(2), bodem: +pos.bodem.toFixed(2), hoogte: Math.max(1, +pos.hoogte.toFixed(2)) };
        const opgeslagen = leesAfstelPosities();
        opgeslagen["album:lantaarn"] = pos;
        schrijfAfstelPosities(opgeslagen);
        plaatsAlbumLantaarn();
        toon();
    }
    function selecteer(aan) {
        geselecteerd = aan;
        lantaarn.classList.toggle("afstel-geselecteerd", aan);
    }

    info.querySelector("button").addEventListener("click", () => {
        const opgeslagen = leesAfstelPosities();
        delete opgeslagen["album:lantaarn"];
        schrijfAfstelPosities(opgeslagen);
        pos = { ...albumIndeling.lantaarn };
        plaatsAlbumLantaarn();
        toon();
    });

    zaal.addEventListener("pointerdown", (e) => {
        if (info.contains(e.target)) return;
        if (!lantaarn.contains(e.target)) { selecteer(false); return; }
        e.preventDefault();
        selecteer(true);
        const r = zaal.getBoundingClientRect();
        const start = { ...pos }, muisX = e.clientX, muisY = e.clientY;
        netGesleept = false;
        function beweeg(ev) {
            if (Math.abs(ev.clientX - muisX) + Math.abs(ev.clientY - muisY) > 3) netGesleept = true;
            pos.x = start.x + (ev.clientX - muisX) / r.width * 100;
            pos.bodem = start.bodem + (ev.clientY - muisY) / r.height * 100;
            plaatsAlbumLantaarnTijdelijk();
        }
        function los() {
            document.removeEventListener("pointermove", beweeg);
            document.removeEventListener("pointerup", los);
            if (netGesleept) zet();
        }
        document.addEventListener("pointermove", beweeg);
        document.addEventListener("pointerup", los);
    });
    function plaatsAlbumLantaarnTijdelijk() {
        lantaarn.style.setProperty("--x", pos.x + "%");
        lantaarn.style.setProperty("--bodem", pos.bodem + "%");
        toon();
    }
    // Na slepen geen Terug: de klik wordt in de capture-fase al tegengehouden.
    zaal.addEventListener("click", (e) => {
        if (netGesleept && lantaarn.contains(e.target)) {
            e.stopPropagation();
            e.preventDefault();
        }
        netGesleept = false;
    }, true);

    lantaarn.addEventListener("wheel", (e) => {
        e.preventDefault();
        selecteer(true);
        pos.hoogte += e.deltaY < 0 ? SCHAAL_STAP : -SCHAAL_STAP;
        zet();
    }, { passive: false });

    document.addEventListener("keydown", (e) => {
        if (!geselecteerd || scherm.style.display === "none") return;
        const stap = e.shiftKey ? 1 : 0.1;
        let raak = true;
        if (e.key === "ArrowLeft")       pos.x -= stap;
        else if (e.key === "ArrowRight") pos.x += stap;
        else if (e.key === "ArrowUp")    pos.bodem -= stap;
        else if (e.key === "ArrowDown")  pos.bodem += stap;
        else if (e.key === "+" || e.key === "=") pos.hoogte += SCHAAL_STAP;
        else if (e.key === "-" || e.key === "_") pos.hoogte -= SCHAAL_STAP;
        else raak = false;
        if (raak) { e.preventDefault(); zet(); }
    });
    toon();
}

function openAlbum() {
    zoomHeelBeeld();
    if (!plakboekAan) return;
    const scherm = document.getElementById("album-scherm");
    const houder = document.getElementById("album-sterren");
    if (!scherm || !houder) return;
    wisAlbumTimers();

    let reeks = leesOngezien();
    const sets = reeks.reduce((lijst, stap, i) => (stap === "set" ? lijst.concat(i) : lijst), []);
    if (sets.length > 1) reeks = reeks.slice(sets[sets.length - 2] + 1);

    let stand = leesPlakboekSterren();
    for (let i = reeks.length - 1; i >= 0; i--) stand += reeks[i] === "set" ? 3 : -1;
    stand = Math.min(Math.max(stand, 0), 2);

    // Vanaf nu is alles gezien, ook als het album halverwege dichtgaat.
    bewaarOngezien([]);
    werkAlbumLantaarnBij();

    houder.innerHTML = plakboekPodiumHtml(stand, [], "ps-groot");
    albumPaginaNu = 0;               // elk bezoek begint op de eerste dubbele pagina
    bouwAlbumPagina();               // vóór plaatsAlbumIndeling: die zet de src
    plaatsAlbumIndeling(houder.firstElementChild);
    scherm.style.display = "flex";
    document.body.classList.add("album-in-beeld");   // verbergt het Schatkamer-afstelpaneel
    laadAlbumBeelden();
    speelAlbumReeks(houder.firstElementChild, reeks, stand);
    werkMuziekKnopBij();
    startZaalMuziek(ZALEN_MUZIEK);
    gloeiDoorgangenOp("album-scherm");
    startAanwijzerTeller();
}

// Terug (de lantaarn): naar het startscherm, muziek uit.
function sluitAlbum() {
    verbergAlbum();
    stopZaalMuziek();
    toonAanwijzer();
}
// Alleen het beeld weg, de muziek loopt door (doorgang naar de Schatkamer).
function verbergAlbum() {
    wisAlbumTimers();
    zetAlbumBoekDicht();
    const scherm = document.getElementById("album-scherm");
    if (scherm) scherm.style.display = "none";
    document.body.classList.remove("album-in-beeld");
    werkAlbumLantaarnBij();
}

// --- Plakboek, fase 3a: het boek klapt open -----------------------------------
// Opgebouwd als een echt boek. De kaft is een 3D-houder met twee kanten:
// voor = kaft-voor.webp, achter = de LINKERhelft van boek-open.webp. Het
// scharnier ligt op de rug van het open boek (precies 50%). Openen, als één
// doorlopende beweging (~1,5 s):
//   a. het schuine boek gaat over in de dichte kaft, die naar het midden
//      vliegt en precies op de rechterhelft van het open boek komt te liggen;
//      de bibliotheek dimt naar donker (.album-dim). Links is nog niets.
//      Pas als de kaft ligt, verschijnt eronder de rechterhelft (.album-open-rechts);
//   b. de kaft zwaait om de rug van rechts naar links (rotateY 0 → -180°);
//      de rechterpagina komt tevoorschijn, voorbij 90° zie je de achterkant
//      (de linkerpagina), die links neerkomt;
//   c. pas als de kaft geland is, is het hele open boek in beeld; dan neemt
//      het complete beeld (.album-open) het stilletjes over.
// Sluiten is dezelfde beweging achteruit (~1,2 s). Alleen transform en
// opacity, via de Web Animations API. Na elke beweging gaat de eindstand in de
// inline-stijl en worden de animaties opgeruimd.
//
// Alle beelden worden bij het openen van het albumscherm geladen en
// gedecodeerd (img.decode); pas daarna reageert het boek op een tik.
//
// rechterhelft = de buitenmaat van de rechterhelft van boek-open (incl. de
// blauwe rand), in % van het vak; die is 787 x 838 px, verhouding 0,939.
// kaftBeeld = de pixelmaat van kaft-voor.webp; kaftZichtbaar / boekZichtbaar =
// het niet-transparante deel van kaft-voor.webp en boek.webp. De kaft wordt
// niet uitgerekt: hij past op hoogte, met zijn linkerrand op de rug. Het
// zichtbare deel is 1094 x 1225 px (0,893), ~5% smaller dan de rechterhelft.
const albumBoekIndeling = {
    rechterhelft: { x0: 50.0, x1: 97.07, y0: 4.14, y1: 93.20 },
    linkerRand: 2.93,
    kaftBeeld: { b: 1216, h: 1294 },
    kaftZichtbaar: { x0: 61 / 1216, x1: 1155 / 1216, y0: 33 / 1294, y1: 1258 / 1294 },
    boekZichtbaar: { x0: 105 / 1199, x1: 1113 / 1199, y0: 11 / 1312, y1: 1217 / 1312 }
};

// Breedte van het zichtbare deel van de kaft als fractie van de rechterhelft
// (1 = precies passend). Hoogte past altijd precies.
function albumKaftBreedteFractie() {
    const r = albumBoekIndeling.rechterhelft, kz = albumBoekIndeling.kaftZichtbaar, kb = albumBoekIndeling.kaftBeeld;
    const helftVerhouding = ((r.x1 - r.x0) / (r.y1 - r.y0)) * (16 / 9);
    const kaftVerhouding = ((kz.x1 - kz.x0) * kb.b) / ((kz.y1 - kz.y0) * kb.h);
    return kaftVerhouding / helftVerhouding;
}
let albumBoekStand = "dicht";      // dicht | bezig | open
let albumBoekTimer = null;
let albumBeeldenKlaar = false;

function albumBoekDelen() {
    const zaal = document.querySelector("#album-scherm .album-zaal");
    if (!zaal) return null;
    return {
        zaal,
        boek: zaal.querySelector(".album-boek"),
        dim: zaal.querySelector(".album-dim"),
        open: zaal.querySelector(".album-open"),
        rechts: zaal.querySelector(".album-open-rechts"),
        vlucht: zaal.querySelector(".album-kaft-vlucht"),
        draai: zaal.querySelector(".album-kaft-draai"),
        gloed: zaal.querySelector(".album-boek-gloed")
    };
}

// Laadt en decodeert alle albumbeelden en warmt de lagen op; daarna mag er
// getikt worden.
function laadAlbumBeelden() {
    const zaal = document.querySelector("#album-scherm .album-zaal");
    if (!zaal || albumBeeldenKlaar) return;
    const beelden = [...zaal.querySelectorAll("img")];
    Promise.all(beelden.map((img) => (img.decode ? img.decode().catch(() => {}) : Promise.resolve())))
        .then(() => warmAlbumBoekOp(albumBoekDelen()))
        .then(() => {
            albumBeeldenKlaar = true;
            zaal.classList.add("beelden-klaar");
        });
}

// Gedecodeerd is nog niet getekend: de eerste keer dat de grote lagen (het
// open boek, de kaft in 3D) in beeld komen, kost het opbouwen ervan een
// merkbare hapering. Daarom worden ze bij het openen van het albumscherm een
// paar frames vrijwel onzichtbaar (opacity 0,01) getekend: de kaft eerst in
// de startstand op het podium, dan op ware grootte half gedraaid zodat ook de
// achterkant meedoet. Daarna terug naar de ruststand.
function warmAlbumBoekOp(d) {
    if (!d || albumRustig()) return Promise.resolve();
    plaatsAlbumKaft(d);
    const lagen = [d.dim, d.open, d.rechts, d.vlucht, d.gloed];
    const volgendeFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
    lagen.forEach((el) => { el.style.opacity = "0.01"; });
    // eerst in de startstand op het podium, dan op ware grootte half gedraaid
    d.vlucht.style.transform = albumKaftStartTransform(d);
    return volgendeFrame().then(volgendeFrame).then(() => {
        d.vlucht.style.transform = "";
        d.draai.style.transform = "rotateY(-100deg)";
    }).then(volgendeFrame).then(volgendeFrame).then(() => {
        lagen.forEach((el) => { el.style.opacity = ""; });
        d.draai.style.transform = "";
    });
}

// Legt de kaft (beide kanten) en de rechterhelft precies op het open boek.
function plaatsAlbumKaft(d) {
    const r = albumBoekIndeling.rechterhelft, kz = albumBoekIndeling.kaftZichtbaar;
    const b = r.x1 - r.x0, h = r.y1 - r.y0;
    Object.assign(d.vlucht.style, { left: r.x0 + "%", top: r.y0 + "%", width: b + "%", height: h + "%" });
    // voorkant: het zichtbare deel van kaft-voor past op hoogte, zonder
    // oprekken, met zijn linkerrand op de rug
    const kw = kz.x1 - kz.x0, kh = kz.y1 - kz.y0;
    const breedte = albumKaftBreedteFractie() * 100 / kw;      // % van de kant
    Object.assign(d.vlucht.querySelector(".album-kaft-voor img").style, {
        left: (-kz.x0 * breedte) + "%", top: (-kz.y0 / kh * 100) + "%",
        width: breedte + "%", height: (100 / kh) + "%"
    });
    // gloed: rond het schuine boek op het podium, ruim eromheen
    const zr = d.zaal.getBoundingClientRect(), br = d.boek.getBoundingClientRect();
    const gb = br.width * 1.7, gh = br.height * 1.35;
    Object.assign(d.gloed.style, {
        left: ((br.left + br.width / 2 - gb / 2 - zr.left) / zr.width * 100) + "%",
        top: ((br.top + br.height / 2 - gh / 2 - zr.top) / zr.height * 100) + "%",
        width: (gb / zr.width * 100) + "%", height: (gh / zr.height * 100) + "%"
    });
    // achterkant: de linkerhelft van het open boek (rand tot rug)
    Object.assign(d.vlucht.querySelector(".album-kaft-achter img").style, {
        left: (-albumBoekIndeling.linkerRand / b * 100) + "%", top: (-r.y0 / h * 100) + "%",
        width: (100 / b * 100) + "%", height: (100 / h * 100) + "%"
    });
}

// De transform die de kaft (oorsprong linksboven) zo verkleint en verschuift
// dat zijn zichtbare deel precies over het schuine boek op het podium ligt.
function albumKaftStartTransform(d) {
    const kr = d.vlucht.getBoundingClientRect(), br = d.boek.getBoundingClientRect();
    const bz = albumBoekIndeling.boekZichtbaar;
    const S = { x: br.left + bz.x0 * br.width, y: br.top + bz.y0 * br.height,
                w: (bz.x1 - bz.x0) * br.width, h: (bz.y1 - bz.y0) * br.height };
    const sx = S.w / (kr.width * albumKaftBreedteFractie()), sy = S.h / kr.height;
    return `translate(${S.x - kr.left}px, ${S.y - kr.top}px) scale(${sx}, ${sy})`;
}

function ruimAlbumBoekAnimatiesOp(d) {
    [d.boek, d.dim, d.open, d.rechts, d.vlucht, d.draai, d.gloed].forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
}

// Eindstanden. "open": het complete open boek in beeld, de rest weg.
function zetAlbumBoekStand(d, stand) {
    const open = stand === "open";
    d.boek.style.opacity = open ? "0" : "";
    d.open.style.opacity = open ? "1" : "";
    ["dim", "rechts", "vlucht", "draai"].forEach((k) => {
        d[k].style.opacity = ""; d[k].style.transform = ""; d[k].style.visibility = "";
    });
    d.zaal.classList.toggle("boek-open", open);
    albumBoekStand = open ? "open" : "dicht";
}

function zetAlbumBoekDicht() {
    clearTimeout(albumBoekTimer);
    const d = albumBoekDelen();
    if (!d) return;
    ruimAlbumBoekAnimatiesOp(d);
    zetAlbumBoekStand(d, "dicht");
}

function albumRustig() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function openAlbumBoek() {
    if (!plakboekAan || albumBoekStand !== "dicht" || !albumBeeldenKlaar) return;
    const d = albumBoekDelen();
    if (!d) return;
    albumBoekStand = "bezig";
    ruimAlbumBoekAnimatiesOp(d);
    const vast = { fill: "both" };
    let duur;

    if (albumRustig()) {
        d.open.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, ...vast });
        d.boek.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, ...vast });
        duur = 400;
    } else {
        plaatsAlbumKaft(d);
        d.vlucht.style.visibility = "visible";
        d.dim.style.visibility = "visible";
        d.rechts.style.visibility = "visible";
        const start = albumKaftStartTransform(d);
        const glijden = "cubic-bezier(0.25, 0.1, 0.25, 1)";
        // a. op het podium vloeien het schuine boek en de platte kaft in elkaar over
        //    (~250 ms, onder een korte gouden gloed die de wissel maskeert);
        //    daarna vliegt de kaft naar de rechterhelft en dimt de bibliotheek.
        d.gloed.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.3 }, { opacity: 0 }],
            { duration: 520, easing: "ease-out", ...vast });
        d.vlucht.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: "ease-in-out", ...vast });
        d.boek.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 80, duration: 250, easing: "ease-in-out", ...vast });
        d.vlucht.animate([{ transform: start }, { transform: "none" }],
            { delay: 160, duration: 620, easing: glijden, ...vast });
        d.dim.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 160, duration: 600, easing: "ease-out", ...vast });
        // pas als de kaft ligt: de rechterhelft eronder
        d.rechts.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 760, duration: 20, ...vast });
        // b. de kaft zwaait om de rug naar links; voorbij 90° de achterkant
        d.draai.animate([{ transform: "rotateY(0deg)" }, { transform: "rotateY(-180deg)" }],
            { delay: 720, duration: 900, easing: "cubic-bezier(0.45, 0.05, 0.35, 1)", ...vast });
        duur = 1620;
    }
    albumBoekTimer = setTimeout(() => {
        zetAlbumBoekStand(d, "open");          // c. het complete beeld neemt het over
        ruimAlbumBoekAnimatiesOp(d);
    }, duur + 20);
}

function sluitAlbumBoek() {
    if (!plakboekAan || albumBoekStand !== "open") return;
    const d = albumBoekDelen();
    if (!d) return;
    albumBoekStand = "bezig";
    ruimAlbumBoekAnimatiesOp(d);
    d.zaal.classList.remove("boek-open");
    const vast = { fill: "both" };
    let duur;

    if (albumRustig()) {
        d.open.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, ...vast });
        d.boek.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, ...vast });
        duur = 400;
    } else {
        plaatsAlbumKaft(d);
        // Zelfde beeld, maar nu uit de losse delen: rechterhelft + kaft op -180°.
        d.open.style.opacity = "0";
        d.vlucht.style.visibility = "visible";
        d.dim.style.visibility = "visible";
        d.rechts.style.visibility = "visible";
        const eind = albumKaftStartTransform(d);
        const glijden = "cubic-bezier(0.25, 0.1, 0.25, 1)";
        // b terug: de kaft zwaait over de rug terug op de rechterpagina
        d.draai.animate([{ transform: "rotateY(-180deg)" }, { transform: "rotateY(0deg)" }],
            { duration: 720, easing: "cubic-bezier(0.45, 0.05, 0.35, 1)", ...vast });
        d.rechts.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 720, duration: 20, ...vast });
        // a terug: de kaft vliegt naar het podium, de bibliotheek komt terug
        d.vlucht.animate([{ transform: "none" }, { transform: eind }],
            { delay: 700, duration: 480, easing: glijden, ...vast });
        d.dim.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 700, duration: 480, easing: "ease-in", ...vast });
        // landen: de platte kaft en het schuine boek vloeien ~250 ms in elkaar
        // over (eerst het boek erbij, dan de kaft weg), onder een korte gouden
        // gloed die het wisselmoment maskeert en daarna wegsterft.
        d.boek.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 1000, duration: 250, easing: "ease-in-out", ...vast });
        d.vlucht.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 1080, duration: 250, easing: "ease-in-out", ...vast });
        d.gloed.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.35 }, { opacity: 0 }],
            { delay: 1000, duration: 450, easing: "ease-out", ...vast });
        duur = 1450;
    }
    albumBoekTimer = setTimeout(() => {
        zetAlbumBoekStand(d, "dicht");
        ruimAlbumBoekAnimatiesOp(d);
    }, duur + 20);
}

// Zet de stappen achter elkaar op de klok. Een vlucht duurt 1,75 s (0,25 s
// wachten + 1,5 s spiraal, zie .ps-ster-nieuw); bij minder beweging is het
// een fade-in van 0,85 s. stand = hoeveel plekken er bij het begin al
// gevuld zijn; elke "ster" gaat naar de eerstvolgende lege plek.
function speelAlbumReeks(rij, reeks, stand) {
    if (!rij) return;
    const rustig = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const VLUCHT = rustig ? 850 : 1750;
    const STRAAL = rustig ? 600 : 1200;
    const VERVAAG = 900;
    let t = 0;
    let gevuld = stand;
    const plan = (ms, fn) => albumTimers.push(setTimeout(fn, ms));

    reeks.forEach((stap) => {
        if (stap === "set") {
            gevuld = 0;
            plan(t, () => {
                rij.querySelectorAll(".ps-ster").forEach((s) => s.classList.remove("ps-ster-nieuw", "sk-schaduw"));
                rij.classList.add("ps-straalt");
            });
            t += STRAAL;
            plan(t, () => {
                rij.classList.remove("ps-straalt");
                rij.querySelectorAll(".ps-ster").forEach((s) => s.classList.add("sk-schaduw"));
            });
            t += VERVAAG;
        } else {
            const plek = plakboekVulvolgorde[gevuld++];
            if (!plek) return;
            plan(t, () => vliegAlbumSterBinnen(rij, plek));
            t += VLUCHT;
        }
    });
}

// Eén ster laten binnenvliegen. De klasse gaat er eerst af en na een
// stijlberekening weer op, zodat dezelfde plek na een volle set opnieuw kan
// vliegen. De plek van de vliegende ster ligt boven de andere twee.
function vliegAlbumSterBinnen(rij, naam) {
    const plek = rij.querySelector(`.ps-${naam}`);
    const ster = plek && plek.querySelector(".ps-ster");
    if (!ster) return;
    rij.querySelectorAll(".ps-plek-nieuw").forEach((p) => p.classList.remove("ps-plek-nieuw"));
    ster.classList.remove("ps-ster-nieuw", "sk-schaduw");
    void getComputedStyle(ster).animationName;
    ster.classList.add("ps-ster-nieuw");
    plek.classList.add("ps-plek-nieuw");
}

function updateXPBalk() {
    const xpVulling = document.getElementById("xp-vulling");
    const xpBoven = document.getElementById("xp");

    // De XP-balk op het startscherm toont het resultaat van de laatste ronde:
    // één tiende per goed antwoord, 10 goed = vol. Begrensd op 0–100%.
    const percentage = Math.min(laatsteRondeGoed, 10) * 10;

    if (xpVulling) xpVulling.style.width = percentage + "%";

    // De kleine XP-teller in de quiz toont de live momentscore van de ronde.
    if (xpBoven) xpBoven.innerHTML = huidigeXP;
}

// Balk direct invullen bij laden van de pagina
updateXPBalk();

// Schildpunten op het schild direct laten zien (uit localStorage).
updateSchildpuntenWeergave();

// Toon meteen de juiste trofee per evangelie.
alleBoekKeys.forEach(toonTrofee);

// Toon meteen de juiste schatkist per niveau.
alleKistKeys.forEach(toonKist);

// Verborgen schat (diamanten kist) meteen in de juiste staat zetten.
werkVerborgenSchatBij();

// Lantaarn van het Bijbelkidsalbum (alleen met plakboekAan).
werkAlbumLantaarnBij();

// Testvlag ?sterren=&winst= (zie plakboekTest): pas na het laden, zodat het
// opstarten van het startscherm het eindscherm niet meer overschrijft.
if (plakboekTest) window.addEventListener("load", startPlakboekTest);
if (afstelModus && plakboekAan) initAlbumLantaarnAfstel();
if (afstelModus && plakboekAan) initAlbumPaginaAfstel();

// Doorgangen tussen de Schatkamer en de albumzaal (alleen met plakboekAan).
bouwDoorgangZones();
if (afstelModus && plakboekAan) {
    initDoorgangAfstel(document.querySelector("#zaal-scherm .sk-zaal"), document.getElementById("zaal-scherm"), "schatkamer");
    initDoorgangAfstel(document.querySelector("#album-scherm .album-zaal"), document.getElementById("album-scherm"), "album");
}

// Avatar + spelernaam direct uit localStorage tonen, zodat ze tussen sessies
// behouden blijven.
updateAvatarWeergave();

// De naam-krimp hangt af van de gemeten breedte van het bordje, en die
// verandert bij venstergrootte (--game-breedte schaalt mee) en zodra het
// Cinzel-lettertype geladen is (bredere glyphs). Herbereken daarom bij resize
// en na fonts.ready, anders klopt de eerste meting bij een fallback-font nog.
function herberekenVoornaamGrootte() {
    const voornaamEl = document.getElementById("speler-voornaam");
    if (voornaamEl) pasVoornaamGrootteAan(voornaamEl);
}
window.addEventListener("resize", herberekenVoornaamGrootte);
if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(herberekenVoornaamGrootte);
}

// Profiel-opstart: toon het startscherm met het laatst actieve profiel, of het
// Nieuw-spel-scherm als er nog geen enkel profiel bestaat.
initProfielOpstart();

// Klik-handlers voor de vier avatar-keuze-knoppen in het nieuw-spel-scherm.
// Wijzigt alleen de visuele selectie; pas op "Start" wordt het opgeslagen.
document.querySelectorAll(".avatar-keuze-btn").forEach((knop) => {
    knop.addEventListener("click", () => markeerAvatarKeuze(knop.dataset.avatar));
});

// =========================
// SCHERMNAVIGATIE — Evangeliën (scherm 1) <-> overige NT-boeken (scherm 2)
// Voor nu alleen de doorgang; scherm 2 is een lege placeholder. De fade en de
// achtergrond zitten in CSS (#nt-scherm-2 / .nt-pijl).
// =========================

// 1 = de Evangeliën (startscherm), 2 = de overige NT-boeken.
let huidigNtScherm = 1;

// Hoe dicht (in px) de muis bij de zijrand moet komen voordat de pijl onthult.
const NT_RAND_PX = 80;

function gaNaarScherm2() {
    zoomHeelBeeld();
    if (huidigNtScherm === 2) return;
    huidigNtScherm = 2;
    const scherm2 = document.getElementById("nt-scherm-2");
    if (scherm2) {
        scherm2.classList.add("zichtbaar");
        scherm2.setAttribute("aria-hidden", "false");
    }
    huidigKastPaneel = 0;            // altijd op paneel 1 binnenkomen
    bouwNtKast(nt2Kast);             // standen verversen bij binnenkomst (live uit localStorage)
    // De rechterpijl hoort bij scherm 1; tijdens de overgang verbergen.
    const pijlRechts = document.getElementById("nt-pijl-naar-2");
    if (pijlRechts) pijlRechts.classList.remove("onthuld");
}

function gaNaarScherm1() {
    zoomHeelBeeld();
    if (huidigNtScherm === 1) return;
    huidigNtScherm = 1;
    const scherm2 = document.getElementById("nt-scherm-2");
    if (scherm2) {
        scherm2.classList.remove("zichtbaar");
        scherm2.setAttribute("aria-hidden", "true");
    }
    const pijlLinks = document.getElementById("nt-pijl-naar-1");
    if (pijlLinks) pijlLinks.classList.remove("onthuld");
    // De "binnenkort"-melding weer verbergen bij het verlaten van scherm 2.
    const melding = document.getElementById("nt2-melding");
    if (melding) melding.classList.remove("zichtbaar");
}

// Klik op een groep-tegel van scherm 2. Voorlopig nog geen vragen erachter: we
// tonen een rustige melding. Later opent dit de quiz/onderdelen van die groep.
function openNtGroep(groep) {
    // Groepen met een boekenplank openen die overlay; enkel-boek-groepen
    // (Handelingen, Openbaring) gaan via directBoekPerGroep direct naar het boek.
    const plankPerGroep = {
        "Brieven van Paulus": boekenplanken.paulus,
        "Algemene brieven": boekenplanken.algemeen
    };
    if (plankPerGroep[groep]) {
        openBoekenplank(plankPerGroep[groep]);
        return;
    }
    // Enkel-boek-groepen (Handelingen, Openbaring) hebben geen plank: zodra er
    // een vragenpool bestaat openen ze direct het niveaukeuze-scherm. De guard op
    // vragenData zorgt dat een groep zonder pool gewoon op de "binnenkort"-melding
    // terugvalt (bv. Openbaring tot zijn pool er is).
    const directBoekPerGroep = {
        "Handelingen": "Handelingen",
        "Openbaring": "Openbaring"
    };
    const direct = directBoekPerGroep[groep];
    if (direct && vragenData[direct]) {
        openBoek(direct);
        return;
    }
    const melding = document.getElementById("nt2-melding");
    if (melding) {
        melding.textContent = `${groep} — binnenkort speelbaar.`;
        melding.classList.add("zichtbaar");
    }
}

// === Boekenplank-overlay (herbruikbaar) =====================================
// Config-gestuurde plank die over scherm 2 verschijnt bij klik op een NT-groep.
// Eén config-object per groep; bouwBoekenplank() (stap 2) vult straks de boeken.
// Stap 1: alleen titel/subtitel zetten + openen/sluiten. De plank is generiek,
// zodat "Algemene brieven" later dezelfde overlay met een andere lijst gebruikt.
// Eén boek = { id, naam, beschikbaar[, cover | embleem] }:
//   id        : interne slug, sluit aan op de trofee-/bestandsnamen
//   naam      : weergavenaam op het naamplaatje (los van id/bestandsnaam)
//   beschikbaar: true zodra er een vragenpool bestaat; tot dan "binnenkort" (stap 3)
//   cover     : optioneel pad naar een VOLLEDIGE cover-afbeelding (boek incl. rug
//               en embleem); die PNG ís dan het boek en vervangt de code-cover.
//   embleem   : optioneel pad naar alleen het symbool, midden op de code-cover;
//               ontbreken cover én embleem, dan tekent de builder een gouden disc.
const boekenplanken = {
    paulus: {
        titel: "Brieven van Paulus",
        subtitel: "Kies een brief",
        // De acht gebundelde Paulusbrieven (zie trofee-overzicht.md), in twee
        // rijen van vier. Romeinen heeft als eerste een vragenpool en is
        // ontgrendeld; de overige zeven blijven beschikbaar: false tot hun pool er is.
        boeken: [
            { id: "romeinen",            naam: "Romeinen",              beschikbaar: true,  cover: "images/boek-romeinen.webp" },
            { id: "korintiers",          naam: "1 & 2 Korintiërs",      beschikbaar: true,  cover: "images/boek-korintiers.webp" },
            { id: "galaten",             naam: "Galaten",               beschikbaar: true,  cover: "images/boek-galaten.webp" },
            { id: "efeziers",            naam: "Efeziërs",              beschikbaar: true,  cover: "images/boek-efeziers.webp" },
            { id: "filippenzen",         naam: "Filippenzen",           beschikbaar: true,  cover: "images/boek-filippenzen.webp" },
            { id: "kolossenzen-filemon", naam: "Kolossenzen & Filemon", beschikbaar: true,  cover: "images/boek-kolossenzen-filemon.webp" },
            { id: "tessalonicenzen",     naam: "1 & 2 Tessalonicenzen", beschikbaar: true,  cover: "images/boek-tessalonicenzen.webp" },
            { id: "timoteus-titus",      naam: "Timoteüs & Titus",      beschikbaar: true,  cover: "images/boek-timoteus-titus.webp" }
        ]
    },
    algemeen: {
        titel: "Algemene brieven",
        subtitel: "Kies een brief",
        // De vier gebundelde algemene brieven (zie trofee-overzicht.md). Nog geen
        // vragenpools -> allemaal beschikbaar: false. "Brieven van Johannes"
        // (1-3 Joh.) staat bewust los van het evangelie "Johannes".
        boeken: [
            { id: "hebreeen",        naam: "Hebreeën",             beschikbaar: true,  cover: "images/boek-hebreeen.webp" },
            { id: "jakobus",         naam: "Jakobus",              beschikbaar: true,  cover: "images/boek-jakobus.webp" },
            { id: "petrus-judas",    naam: "Petrus & Judas",       beschikbaar: true,  cover: "images/boek-petrus-judas.webp" },
            { id: "johannesbrieven", naam: "Brieven van Johannes", beschikbaar: true,  cover: "images/boek-johannesbrieven.webp" }
        ]
    }
};

function openBoekenplank(config) {
    zoomHeelBeeld();
    const overlay = document.getElementById("boekenplank");
    if (!overlay) return;

    const titel = document.getElementById("boekenplank-titel");
    const subtitel = document.getElementById("boekenplank-subtitel");
    if (titel) titel.textContent = config.titel || "";
    if (subtitel) subtitel.textContent = config.subtitel || "";

    // Eventuele "binnenkort"-melding van een vorige keer wissen bij het openen.
    const melding = document.getElementById("boekenplank-melding");
    if (melding) {
        melding.textContent = "";
        melding.classList.remove("zichtbaar");
    }

    bouwBoekenplank(config);

    overlay.classList.add("zichtbaar");
    overlay.setAttribute("aria-hidden", "false");
}

// Klik op een boek op de plank: speelbaar -> start de quiz-engine met de
// weergavenaam (sleutel in vragenData); nog niet speelbaar -> vriendelijke
// "binnenkort"-melding, zonder fout.
function kiesPlankBoek(boek) {
    if (boek.beschikbaar) {
        sluitBoekenplank();
        openBoek(boek.naam);
    } else {
        toonPlankMelding("Binnenkort beschikbaar");
    }
}

function toonPlankMelding(tekst) {
    const melding = document.getElementById("boekenplank-melding");
    if (!melding) return;
    melding.textContent = tekst;
    melding.classList.add("zichtbaar");
}

// Vult de plank config-gestuurd: rijen van vier boeken, elk met een boek-cover
// (plaatshouder-embleem of echte symboolafbeelding) en een gouden naamplaatje.
// Generiek: "Algemene brieven" gebruikt later dezelfde builder met een andere
// boekenlijst. Het klikgedrag + de beschikbaar-logica komen in stap 3.
function bouwBoekenplank(config) {
    const planken = document.getElementById("boekenplank-planken");
    if (!planken) return;
    planken.innerHTML = "";

    const boeken = config.boeken || [];
    const perRij = 4;

    for (let start = 0; start < boeken.length; start += perRij) {
        const rij = document.createElement("div");
        rij.className = "boekenplank-rij";

        boeken.slice(start, start + perRij).forEach((boek) => {
            const knop = document.createElement("button");
            knop.type = "button";
            knop.className = "plank-boek";
            knop.dataset.id = boek.id;
            knop.setAttribute("aria-label", boek.naam);

            const cover = document.createElement("div");
            cover.className = "plank-boek-cover";

            // Drie cover-varianten, van "echtst" naar plaatshouder:
            //   boek.cover  -> volledige cover-afbeelding (groen boek incl. embleem);
            //                  de PNG ís het boek, dus geen code-getekende blauwe cover.
            //   boek.embleem-> alleen het symbool, gecentreerd op de blauwe code-cover.
            //   geen van beide -> code-getekende gouden plaatshouder-disc.
            if (boek.cover) {
                cover.classList.add("plank-boek-cover-foto");
                const coverImg = document.createElement("img");
                coverImg.className = "plank-cover-img";
                coverImg.src = boek.cover;
                coverImg.alt = "";
                cover.appendChild(coverImg);
            } else {
                let embleem;
                if (boek.embleem) {
                    embleem = document.createElement("img");
                    embleem.className = "plank-embleem";
                    embleem.src = boek.embleem;
                    embleem.alt = "";
                } else {
                    embleem = document.createElement("div");
                    embleem.className = "plank-embleem plank-embleem-plaatshouder";
                }
                cover.appendChild(embleem);
            }

            const naam = document.createElement("div");
            naam.className = "plank-naam";
            naam.textContent = boek.naam;

            // Nog niet speelbaar: dimmen + een klein gouden slotje op de cover.
            if (!boek.beschikbaar) {
                knop.classList.add("vergrendeld");
                const slot = document.createElement("span");
                slot.className = "plank-slot";
                slot.setAttribute("aria-hidden", "true");
                slot.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 0 1 6 0v3H9z"/></svg>';
                cover.appendChild(slot);
            }

            knop.append(cover, naam);
            knop.addEventListener("click", () => kiesPlankBoek(boek));
            rij.appendChild(knop);
        });

        planken.appendChild(rij);
    }
}

function sluitBoekenplank() {
    const overlay = document.getElementById("boekenplank");
    if (!overlay) return;
    overlay.classList.remove("zichtbaar");
    overlay.setAttribute("aria-hidden", "true");
}

// === NT-scherm 2: vier groepen als boeken op stenen plateaus ================
// Config-gestuurd, in dezelfde stijl als de Schatkamer-vitrines. Per positie
// drie beeldlagen (plateau, klikbaar boek, naambordje) + de naam in code op het
// bordje. Maten/posities zijn ruwe startwaarden (evangelie-x'en als basis) en
// worden later fijn afgesteld. De klik roept de bestaande openNtGroep() aan.
const ntScherm2 = {
    plateauBron: "images/stenen_plateau.webp",
    bordBron:    "images/naambordje.webp",
    // Gedeelde maten (size) voor boek/plateau/bord/naam — gelden voor alle boeken.
    boekHoogte:     "21%",
    plateauBreedte: "17.4%",
    bordBreedte:    "12%",
    naamBreedte:    "11%",
    naamHoogte:     "4%",
    naamGrootte:    "0.70cqi",
    // Per boek: eigen x PER LAAG (plateauX/boekX/bordX/naamX), zodat je het boek
    // los van het plateau kunt centreren — handig bij de schuin gerenderde covers.
    // De boekhoogte is gedeeld (zie boven); per laag wel een eigen bodem.
    // De drie bodems (plateau/bord/naam) zijn bewust voor alle vier gelijk en
    // naamX = bordX, zodat de namen ook op een telefoon op één lijn staan.
    // Afstelbaar via ?afstel=aan.
    boeken: [
        { naam: "Handelingen",        groep: "Handelingen",        boek: "images/handelingenboek.webp",
          plateauX: "20.94%", boekX: "16.77%", bordX: "20.47%", naamX: "20.47%",
          boekBodem: "10%", plateauBodem: "-0.58%", bordBodem: "2.3%", naamBodem: "5.15%" },
        { naam: "Brieven van Paulus", groep: "Brieven van Paulus", boek: "images/brievenvanpaulusboek.webp",
          plateauX: "35.85%", boekX: "31.51%", bordX: "35.85%", naamX: "35.85%",
          boekBodem: "10%", plateauBodem: "-0.58%", bordBodem: "2.3%", naamBodem: "5.15%" },
        { naam: "Algemene brieven",   groep: "Algemene brieven",   boek: "images/algemenebrievenboek.webp",
          plateauX: "50.64%", boekX: "46.1%", bordX: "50.9%", naamX: "50.9%",
          boekBodem: "10%", plateauBodem: "-0.58%", bordBodem: "2.3%", naamBodem: "5.15%" },
        { naam: "Openbaring",         groep: "Openbaring",         boek: "images/apocalypseboek.webp",
          plateauX: "65.75%", boekX: "60.92%", bordX: "66.06%", naamX: "66.06%",
          boekBodem: "10%", plateauBodem: "-0.58%", bordBodem: "2.3%", naamBodem: "5.15%" }
    ]
};

// Laadscherm (index.html): scherm 2 is bij het openen nog niet te zien, dus
// zijn afbeeldingen hoeven daar niet op te wachten en mogen het startscherm
// ook geen bandbreedte afsnoepen. window.naStartscherm() (van het laadscherm)
// voert een taak uit zodra het startscherm getoond is, of meteen als dat al zo
// is. Zonder laadscherm gewoon direct. Bewust een andere naam dan
// naStartscherm: een functiedeclaratie hier zou window.naStartscherm
// overschrijven.
function naLaadscherm(taak) {
    if (typeof window.naStartscherm === "function") window.naStartscherm(taak);
    else taak();
}
function zetBronNaStart(img, url) {
    naLaadscherm(() => { img.src = url; });
}

function bouwNtScherm2() {
    const houder = document.getElementById("nt2-boeken");
    if (!houder) return;
    houder.innerHTML = "";

    ntScherm2.boeken.forEach((b, i) => {
        // 1) Stenen plateau (achterste laag). Eigen bodem, gedeelde breedte.
        const plateau = document.createElement("img");
        plateau.className = "nt2-plateau";
        plateau.alt = "";
        zetBronNaStart(plateau, ntScherm2.plateauBron);
        plateau.style.left = b.plateauX;
        plateau.style.bottom = b.plateauBodem;
        plateau.style.width = ntScherm2.plateauBreedte;

        // 2) Het boek (klikbaar buiten afstel; eigen hoogte + bodem per boek).
        const knop = document.createElement("button");
        knop.type = "button";
        knop.className = "nt2-boek";
        knop.style.left = b.boekX;
        knop.style.bottom = b.boekBodem;
        knop.style.height = ntScherm2.boekHoogte;   // gedeelde hoogte voor alle vier
        knop.setAttribute("aria-label", b.naam);
        if (!afstelModus) knop.addEventListener("click", () => openNtGroep(b.groep));

        const boekImg = document.createElement("img");
        boekImg.className = "nt2-boek-img";
        boekImg.alt = b.naam;
        zetBronNaStart(boekImg, b.boek);
        knop.appendChild(boekImg);

        // 2b) Glow-host als APARTE <div> (geen <button>). Een <button> klipt zijn
        // pseudo-element op de border-box, waardoor de radiale hover-glow een
        // rechthoek werd; een <div> klipt niet, dus de glow waaiert rond uit zoals
        // op scherm 1. Kopieert exact de boekpositie (left/bottom/hoogte) en laat de
        // knop-positionering, -klik en -afstel volledig ongemoeid. Puur decoratief
        // (pointer-events uit in CSS); licht op via een hover-koppeling op de knop.
        const glow = document.createElement("div");
        glow.className = "nt2-boek-glow";
        glow.setAttribute("aria-hidden", "true");
        glow.style.left = b.boekX;
        glow.style.bottom = b.boekBodem;
        glow.style.height = ntScherm2.boekHoogte;
        knop.addEventListener("mouseenter", () => glow.classList.add("aan"));
        knop.addEventListener("mouseleave", () => glow.classList.remove("aan"));

        // 3) Naambordje + de naam er in code overheen.
        const bord = document.createElement("img");
        bord.className = "nt2-bord";
        bord.alt = "";
        zetBronNaStart(bord, ntScherm2.bordBron);
        bord.style.left = b.bordX;
        bord.style.bottom = b.bordBodem;
        bord.style.width = ntScherm2.bordBreedte;

        const naam = document.createElement("div");
        naam.className = "nt2-naam";
        naam.textContent = b.naam;
        naam.style.left = b.naamX;
        naam.style.bottom = b.naamBodem;
        naam.style.width = ntScherm2.naamBreedte;
        naam.style.height = ntScherm2.naamHoogte;
        naam.style.fontSize = ntScherm2.naamGrootte;

        // In afstelmodus elk element stempelen (selectie + koppeling naar de
        // config) zodat het scherm-2-spoor in initAfstel ze kan plaatsen.
        if (afstelModus) {
            [["plateau", plateau], ["boek", knop], ["bord", bord], ["naam", naam]].forEach(([laag, el]) => {
                el.dataset.boekIndex = i;
                el.dataset.laag = laag;
                el.dataset.afstelNaam = b.naam + " — " + laag;
            });
        }

        houder.append(plateau, knop, glow, bord, naam);
    });
}

// === NT-prijzenkast op scherm 2 (individuele trofeeën) ======================
// Compacte, config-gestuurde kast-renderer voor de rechterkast op scherm 2.
// Bedenkt de nissen NIET opnieuw, maar leest ze uit de bestaande NT-zaal-
// vitrineconfigs (één bron van waarheid). Vier groepen onder elkaar, in
// canonieke volgorde. Geen kisten/Verborgen Schat hier (die staan op scherm 1).
// Herbruikbaar: dezelfde renderer zou later ook scherm 1 kunnen voeden.
// Twee doorschuifbare panelen; één tegelijk in beeld (eigen carrousel binnen de
// kast). Elk paneel = een achtergrond-PNG met geschilderde nissen + de groepen
// die erin horen. De nissen komen uit de bestaande vitrineconfigs (één bron van
// waarheid); de enkel-nissen (Handelingen/Openbaring) staan inline.
// Leidt de kast-nissen af uit de vitrine-nissen: alleen sleutel/basis/naam (de
// bron van waarheid). De POSITIE komt uit het raster van de groep, niet per
// stuk. Maakt nieuwe objecten (geen mutatie van de gedeelde vitrineconfig).
function kastNissen(vitrineNissen) {
    return vitrineNissen.map((n) => ({ sleutel: n.sleutel, basis: n.basis, naam: n.naam }));
}

// ====== Afstelbare kast-getallen ======
// Per groep een raster (oorsprong + kolom-/rijafstand + breedte) i.p.v. losse
// posities. Zo stel je een groep af met een paar getallen; uitzonderingen nudge
// je via `offsets` (per nis-index: { dx, dy } in % van het paneel, optioneel
// `breedte`). Alle waarden zijn % van het PANEEL (de kast-rechthoek).
//
//   raster: { x0, y0, kolStap, rijStap, kolommen, breedte }
//     x0/y0    = MIDDEN van de eerste nis (linksboven)
//     kolStap  = horizontale afstand tussen nis-middens
//     rijStap  = verticale afstand tussen rij-middens
//     kolommen = aantal per rij (rijen volgen uit het aantal nissen)
//     breedte  = trofeebreedte (% paneel); naambordje hangt er via CSS onder
//   Enkele grote nissen (Handelingen/Openbaring) hebben geen raster maar een
//   directe x/y/breedte per nis.
const nt2Kast = {
    panelen: [
        {
            achtergrond: "images/nt2-kast-paneel1.webp",
            groepen: [
                { zone: "handelingen",
                  nissen: [
                      { sleutel: "trofee_handelingen", basis: "handelingen", naam: "Handelingen",
                        x: "54.52%", y: "25.12%", breedte: "20.60%",
                        labelX: "54.79%", labelY: "39.04%", labelBreedte: "27.30%" }
                  ] },
                { zone: "paulusbrieven",
                  nissen: [
                      { sleutel: "trofee_romeinen", basis: "romeinen", naam: "Romeinen",
                        x: "19.50%", y: "60.35%", breedte: "17.60%",
                        labelX: "19.49%", labelY: "71.49%", labelBreedte: "16.20%" },
                      { sleutel: "trofee_korintiers", basis: "korintiers", naam: "Korintiërs",
                        x: "41.69%", y: "60.56%", breedte: "17.00%",
                        labelX: "41.96%", labelY: "71.49%", labelBreedte: "17.00%" },
                      { sleutel: "trofee_galaten", basis: "galaten", naam: "Galaten",
                        x: "65.49%", y: "60.13%", breedte: "17.80%",
                        labelX: "65.23%", labelY: "71.49%", labelBreedte: "16.80%" },
                      { sleutel: "trofee_efeziers", basis: "efeziers", naam: "Efeziërs",
                        x: "87.70%", y: "63.98%", breedte: "11.40%",
                        labelX: "88.49%", labelY: "71.52%", labelBreedte: "16.60%" },
                      { sleutel: "trofee_filippenzen", basis: "filippenzen", naam: "Filippenzen",
                        x: "18.96%", y: "86.62%", breedte: "11.20%",
                        labelX: "19.50%", labelY: "94.36%", labelBreedte: "17.00%" },
                      { sleutel: "trofee_kolossenzen_filemon", basis: "kolossenzen-filemon", naam: "Kolossenzen",
                        x: "41.70%", y: "87.26%", breedte: "11.20%",
                        labelX: "41.96%", labelY: "94.36%", labelBreedte: "14.60%" },
                      { sleutel: "trofee_tessalonicenzen", basis: "tessalonicenzen", naam: "Tessalonicenzen",
                        x: "65.23%", y: "87.48%", breedte: "11.60%",
                        labelX: "65.23%", labelY: "94.38%", labelBreedte: "13.00%" },
                      { sleutel: "trofee_timoteus_titus", basis: "timoteus-titus", naam: "Timoteüs",
                        x: "87.96%", y: "87.48%", breedte: "10.60%",
                        labelX: "88.23%", labelY: "94.39%", labelBreedte: "17.00%" }
                  ] }
            ]
        },
        {
            achtergrond: "images/nt2-kast-paneel2.webp",
            groepen: [
                { zone: "algemenebrieven",
                  nissen: [
                      { sleutel: "trofee_hebreeen", basis: "hebreeen", naam: "Hebreeën",
                        x: "13.90%", y: "30.44%", breedte: "11.80%",
                        labelX: "13.91%", labelY: "38.60%", labelBreedte: "18.40%" },
                      { sleutel: "trofee_jakobus", basis: "jakobus", naam: "Jakobus",
                        x: "36.37%", y: "30.02%", breedte: "12.60%",
                        labelX: "37.17%", labelY: "38.60%", labelBreedte: "21.80%" },
                      { sleutel: "trofee_petrus_judas", basis: "petrus-judas", naam: "Petrus & Judas",
                        x: "57.76%", y: "29.15%", breedte: "13.60%",
                        labelX: "58.31%", labelY: "38.60%", labelBreedte: "20.40%" },
                      { sleutel: "trofee_johannesbrieven", basis: "johannesbrieven", naam: "1-3 Johannes",
                        x: "79.98%", y: "27.24%", breedte: "16.60%",
                        labelX: "80.24%", labelY: "38.59%", labelBreedte: "20.00%" }
                  ] },
                { zone: "openbaring",
                  nissen: [
                      { sleutel: "trofee_openbaring", basis: "openbaring", naam: "Openbaring",
                        x: "47.87%", y: "69.33%", breedte: "24.40%",
                        labelX: "48.14%", labelY: "85.81%", labelBreedte: "27.30%" }
                  ] }
            ]
        }
    ]
};

// Geeft ELK element een eigen positie (trofee + naambordje), als %-strings van
// het paneel. Het raster dient alleen als STARTwaarde: hieruit worden trofee-
// x/y/breedte berekend als die nog niet bestaan; het naambordje krijgt een
// startpositie net onder de trofee. Daarna stelt de afstelmodus elk element los
// bij en schrijft de waarden hierheen terug. Eén keer draaien bij het laden.
function expandeerKastPosities(kast) {
    kast.panelen.forEach((pan) => {
        pan.groepen.forEach((groep) => {
            groep.nissen.forEach((nis, i) => {
                if (nis.x === undefined && groep.raster) {
                    const r = groep.raster;
                    const kol = i % r.kolommen, rij = Math.floor(i / r.kolommen);
                    nis.x = (r.x0 + kol * r.kolStap).toFixed(2) + "%";
                    nis.y = (r.y0 + rij * r.rijStap).toFixed(2) + "%";
                    nis.breedte = r.breedte + "%";
                }
                if (nis.labelX === undefined) {              // startpositie van het naambordje
                    const tx = parseFloat(nis.x), ty = parseFloat(nis.y), tb = parseFloat(nis.breedte);
                    nis.labelX = tx.toFixed(2) + "%";
                    nis.labelY = (ty + 12).toFixed(2) + "%";        // net onder de trofee
                    nis.labelBreedte = (tb * 1.3).toFixed(2) + "%";
                }
            });
        });
    });
}
expandeerKastPosities(nt2Kast);

// Welk kastpaneel nu in beeld is — eigen state, los van huidigNtScherm.
let huidigKastPaneel = 0;

// Bouwt het ACTIEVE kastpaneel op: paneel-PNG als achtergrond + per groep een
// kopje-overlay en de trofeeën in hun nissen (absoluut geplaatst uit de config).
// Werkt ook de 1/2-indicator en de pijl-zichtbaarheid bij.
function bouwNtKast(kast) {
    const houder = document.getElementById("nt2-kast");
    const inhoud = document.getElementById("nt2-kast-inhoud");
    if (!houder || !inhoud) return;

    const aantal = kast.panelen.length;
    huidigKastPaneel = Math.min(aantal - 1, Math.max(0, huidigKastPaneel));
    const paneel = kast.panelen[huidigKastPaneel];

    // Paneel-PNG als achtergrond (met nette placeholder-fallback als hij mist).
    naLaadscherm(() => zetSchatkamerAchtergrond(houder, paneel.achtergrond, ""));

    inhoud.innerHTML = "";
    paneel.groepen.forEach((groep, g) => {
        // Geen groepskopjes (de namen staan al op de boeken + naamplaatjes). Per
        // nis een LOSSE trofee + een LOS naambordje, elk met een eigen positie en
        // — in afstelmodus — eigen stempel zodat ze los af te stellen zijn.
        groep.nissen.forEach((nis, i) => {
            const trofee = maakKastTrofee(nis, groep.zone);
            const label  = maakKastLabel(nis, groep.zone);
            if (afstelModus) {
                stempelKast(trofee, "trofee", huidigKastPaneel, g, i, nis.naam);
                if (label) stempelKast(label, "label", huidigKastPaneel, g, i, nis.naam + " (bordje)");
            }
            inhoud.appendChild(trofee);
            if (label) inhoud.appendChild(label);
        });
    });

    // 1/2-indicator + pijl-zichtbaarheid (links verborgen op paneel 1, rechts op het laatste).
    const indicator = document.getElementById("nt2-kast-indicator");
    if (indicator) indicator.textContent = `${huidigKastPaneel + 1} / ${aantal}`;
    const pijlLinks = houder.querySelector(".kast-pijl-links");
    const pijlRechts = houder.querySelector(".kast-pijl-rechts");
    if (pijlLinks) pijlLinks.classList.toggle("verborgen", huidigKastPaneel === 0);
    if (pijlRechts) pijlRechts.classList.toggle("verborgen", huidigKastPaneel === aantal - 1);
}

// Koppelt een element aan zijn nis in nt2Kast (voor het kast-afstelspoor).
function stempelKast(el, type, p, g, i, naam) {
    el.dataset.kastType = type;          // "trofee" of "label"
    el.dataset.kastPaneel = p;
    el.dataset.kastGroep = g;
    el.dataset.kastNis = i;
    el.dataset.afstelNaam = naam;
}

// Losse trofee, gecentreerd op nis.x/nis.y, breedte nis.breedte. Stand LIVE via
// leesTrofeeStand(); states via de vitrine-filterrecepten. Klik (buiten afstel)
// -> de zone in de Schatkamer. Silhouet als de kunst nog ontbreekt.
function maakKastTrofee(nis, zone) {
    const wrap = document.createElement("div");
    wrap.className = "kast-nis";
    wrap.style.left = nis.x;
    wrap.style.top = nis.y;
    wrap.style.width = nis.breedte;
    wrap.title = nis.naam;

    const stand = leesTrofeeStand(nis.sleutel);          // "geen"|"brons"|"zilver"|"goud"
    const img = document.createElement("img");
    img.className = "kast-trofee " + (stand === "geen" ? "sk-schaduw" : stand);
    zetBronNaStart(img, `images/${nis.basis}-zilver.webp`);
    img.alt = "Trofee van " + nis.naam;
    img.addEventListener("error", () => {
        const sil = document.createElement("div");
        sil.className = "kast-trofee kast-trofee-silhouet";
        img.replaceWith(sil);
    }, { once: true });
    wrap.appendChild(img);

    if (!afstelModus) wrap.addEventListener("click", () => naarSchatkamerZone(zone));
    return wrap;
}

// Los naambordje, gecentreerd op nis.labelX/nis.labelY, breedte nis.labelBreedte.
// Eigen element (geen kind van de trofee) zodat het onafhankelijk te plaatsen en
// af te stellen is. Ornate naambordje + goud-gradiënt-tekst (uit lang/nl.js).
function maakKastLabel(nis, zone) {
    const afk = (typeof NL !== "undefined" && NL.afkortingen[nis.basis]) || "";
    if (!afk) return null;
    const label = document.createElement("div");
    label.className = "kast-label";
    label.style.left = nis.labelX;
    label.style.top = nis.labelY;
    label.style.width = nis.labelBreedte;
    label.title = nis.naam;

    const tekst = document.createElement("span");
    tekst.className = "kast-label-tekst";
    tekst.textContent = afk;
    label.appendChild(tekst);

    if (!afstelModus) label.addEventListener("click", () => naarSchatkamerZone(zone));
    return label;
}

// Doorschuiven tussen de kastpanelen. Eigen pijltjes + eigen state, dus botst
// niet met de schermcarrousel (die op de ArrowLeft/Right-toetsen reageert).
function kastPaneel(richting) {
    const aantal = nt2Kast.panelen.length;
    const nieuw = Math.min(aantal - 1, Math.max(0, huidigKastPaneel + richting));
    if (nieuw === huidigKastPaneel) return;
    huidigKastPaneel = nieuw;
    bouwNtKast(nt2Kast);
}

// Klik op een kast-nis: open de Schatkamer-zaal en zoom meteen in op de
// bijbehorende zone (kast = samenvatting, Schatkamer = detail).
function naarSchatkamerZone(zoneId) {
    const zone = schatkamerZalen.nt.zones.find((z) => z.id === zoneId);
    if (!zone) return;
    openSchatkamer();
    zoomNaarZone(zone);
}

// Hulp: staat er een schermvullende overlay open (quiz, keuze, naslag, schatkamer)?
// Dan mogen de pijltjestoetsen niet van hoofdscherm wisselen.
function eenOverlayOpen() {
    const overlays = document.querySelectorAll(".quiz-overlay, .schatkamer-overlay, .avatar-detail-overlay");
    if (Array.from(overlays).some((o) => o.style.display && o.style.display !== "none")) return true;
    // De boekenplank schakelt via een class (geen display), dus apart checken.
    const plank = document.getElementById("boekenplank");
    return !!(plank && plank.classList.contains("zichtbaar"));
}

(function initSchermnavigatie() {
    const container = document.getElementById("game-container");
    if (!container) return;

    bouwNtScherm2();                 // vier NT-boeken op plateaus opbouwen
    bouwNtKast(nt2Kast);             // de NT-prijzenkast (individuele trofeeën) rechts

    // Muis bij de zijrand -> de bijbehorende pijl onthullen. Alleen op echte
    // hover-apparaten; op touch staan de pijlen via de CSS-media-query al zacht
    // zichtbaar, en daar zou mousemove maar tot geflikker leiden.
    if (window.matchMedia("(hover: hover)").matches) {
        container.addEventListener("mousemove", (e) => {
            const r = container.getBoundingClientRect();
            const pijlRechts = document.getElementById("nt-pijl-naar-2");
            const pijlLinks = document.getElementById("nt-pijl-naar-1");

            if (huidigNtScherm === 1 && pijlRechts) {
                const bijRand = e.clientX <= r.right && (r.right - e.clientX) <= NT_RAND_PX;
                pijlRechts.classList.toggle("onthuld", bijRand);
            } else if (huidigNtScherm === 2 && pijlLinks) {
                const bijRand = e.clientX >= r.left && (e.clientX - r.left) <= NT_RAND_PX;
                pijlLinks.classList.toggle("onthuld", bijRand);
            }
        });

        // Verlaat de muis de game-container, dan de pijlen weer verbergen.
        container.addEventListener("mouseleave", () => {
            const pijlRechts = document.getElementById("nt-pijl-naar-2");
            const pijlLinks = document.getElementById("nt-pijl-naar-1");
            if (pijlRechts) pijlRechts.classList.remove("onthuld");
            if (pijlLinks) pijlLinks.classList.remove("onthuld");
        });
    }

    // Toetsenbord: -> vooruit op scherm 1, <- terug op scherm 2. Niet als er in een
    // tekstveld wordt getypt of als er een overlay open staat.
    document.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        if (afstelModus) return;                 // pijltjes zijn in afstel voor nudgen; navigeer met de pijlknoppen
        const tag = (e.target.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea") return;
        if (eenOverlayOpen()) return;
        if (e.key === "ArrowRight" && huidigNtScherm === 1) gaNaarScherm2();
        else if (e.key === "ArrowLeft" && huidigNtScherm === 2) gaNaarScherm1();
    });
})();

// Is het startscherm (scherm 1 of 2) vrij: geen venster of boekenplank open,
// niet ingezoomd (eigen zoom of die van de browser) en geen afstelmodus?
function startschermVrij() {
    const venster = document.querySelector(".album-venster");
    return !afstelModus && !eenOverlayOpen() &&
        !(venster && venster.style.display && venster.style.display !== "none") &&
        eigenZoom.z === 1 && !(window.visualViewport && window.visualViewport.scale > 1.01);
}

// Vegen met één vinger op het startscherm: naar links = scherm 2, naar rechts =
// scherm 1. Zelfde opzet als het bladeren in het album. Doet niets als er een
// venster open is of als er ingezoomd is (dan schuift die vinger het beeld), en
// niet vanaf de rand van het scherm: daar zit het teruggebaar van de telefoon.
(function koppelSchermVegen() {
    const container = document.getElementById("game-container");
    if (!container) return;
    const VEEG_RAND_PX = 20;
    const VEEG_MIN_PX = 40;
    let start = null;
    let geveegd = false;

    document.addEventListener("touchstart", (e) => {
        start = null;                            // ook bij een tweede vinger: vervalt
        geveegd = false;
        if (e.touches.length !== 1 || !startschermVrij()) return;
        // Ook de zwarte balken naast het beeld doen mee, maar het laadscherm en
        // de draai-hint niet.
        if (e.target !== document.body && e.target !== document.documentElement && !container.contains(e.target)) return;
        const { clientX: x, clientY: y } = e.touches[0];
        if (x < VEEG_RAND_PX || x > document.documentElement.clientWidth - VEEG_RAND_PX) return;
        start = { x, y };
    }, { capture: true, passive: true });

    document.addEventListener("touchcancel", () => { start = null; }, { capture: true, passive: true });

    document.addEventListener("touchend", (e) => {
        const van = start;
        start = null;
        if (!van || e.touches.length > 0 || e.changedTouches.length !== 1 || !startschermVrij()) return;
        const dx = e.changedTouches[0].clientX - van.x;
        const dy = e.changedTouches[0].clientY - van.y;
        if (Math.abs(dx) < Math.max(VEEG_MIN_PX, container.clientWidth * 0.08) ||
            Math.abs(dx) < Math.abs(dy) * 1.5) return;
        geveegd = true;
        if (dx < 0) gaNaarScherm2();
        else gaNaarScherm1();
    }, { capture: true, passive: true });

    // Na een veeg geen klik: er mag geen boek, menu of kist opengaan. detail 0
    // is het toetsenbord of een schermlezer en telt altijd als een echte klik.
    document.addEventListener("click", (e) => {
        if (!geveegd || e.detail === 0) return;
        geveegd = false;
        e.stopPropagation();
        e.preventDefault();
    }, true);
})();

// --- Zoomhint (telefoon liggend) ---------------------------------------------
// Een strook boven de boeken die één keer per apparaat vertelt dat je met twee
// vingers kunt inzoomen. Verschijnt pas als scherm 1 vrij is en verdwijnt na
// ZOOM_HINT_MS, of meteen bij zoomen, een venster of scherm 2. Onthouden
// (localStorage) zodra hij ZOOM_HINT_GEZIEN_MS te zien was of er gezoomd is.
const ZOOM_HINT_SLEUTEL = "zoomHintGezien";
const ZOOM_HINT_WACHT_MS = 600;
const ZOOM_HINT_MS = 6000;
const ZOOM_HINT_GEZIEN_MS = 2000;

(function initZoomHint() {
    const hint = document.getElementById("zoom-hint");
    const tekst = (typeof NL !== "undefined" && NL.zoomHint) || "";
    if (!hint || !tekst || afstelModus) return;
    try {
        if (localStorage.getItem(ZOOM_HINT_SLEUTEL) === "1") return;
    } catch (e) { /* geen opslag: de hint verschijnt eens per bezoek */ }

    const telefoon = window.matchMedia("(orientation: landscape) and (max-height: 500px) and (pointer: coarse)");
    let gezien = false, zichtbaar = false;
    let wachtTimer = null, gezienTimer = null, wegTimer = null;

    const isGezoomd = () => eigenZoom.z > 1 || !!(window.visualViewport && window.visualViewport.scale > 1.01);
    const magTonen = () => telefoon.matches && huidigNtScherm === 1 && !document.hidden &&
        !document.getElementById("laadscherm") && startschermVrij();

    function onthoud() {
        gezien = true;
        try { localStorage.setItem(ZOOM_HINT_SLEUTEL, "1"); } catch (e) { /* alleen dit bezoek */ }
    }
    function verberg() {
        zichtbaar = false;
        clearTimeout(gezienTimer);
        clearTimeout(wegTimer);
        hint.classList.remove("zichtbaar");
        if (gezien) stop();
    }
    function toon() {
        wachtTimer = null;
        if (gezien || zichtbaar || !magTonen()) return;
        zichtbaar = true;
        hint.textContent = tekst;
        hint.classList.add("zichtbaar");
        gezienTimer = setTimeout(onthoud, ZOOM_HINT_GEZIEN_MS);
        wegTimer = setTimeout(verberg, ZOOM_HINT_MS);
    }
    function werkBij() {
        if (telefoon.matches && isGezoomd()) onthoud();
        const mag = !gezien && magTonen();
        if (zichtbaar) {
            if (!magTonen()) verberg();
        } else if (gezien) {
            stop();
        } else if (!mag) {
            clearTimeout(wachtTimer);
            wachtTimer = null;
        } else if (!wachtTimer) {
            wachtTimer = setTimeout(toon, ZOOM_HINT_WACHT_MS);
        }
    }

    // Vensters, scherm 2 en de boekenplank wisselen via style of class; de eigen
    // zoom zet een class op <html>; het laadscherm verdwijnt uit <body>.
    const kijker = new MutationObserver(werkBij);
    function stop() {
        clearTimeout(wachtTimer);
        kijker.disconnect();
        telefoon.removeEventListener("change", werkBij);
        document.removeEventListener("visibilitychange", werkBij);
        if (window.visualViewport) window.visualViewport.removeEventListener("resize", werkBij);
    }
    const attributen = { attributes: true, attributeFilter: ["style", "class"] };
    document.querySelectorAll(".quiz-overlay, .schatkamer-overlay, .avatar-detail-overlay, .album-venster, #boekenplank, #nt-scherm-2")
        .forEach((el) => kijker.observe(el, attributen));
    kijker.observe(document.documentElement, attributen);
    kijker.observe(document.body, { childList: true });
    telefoon.addEventListener("change", werkBij);
    document.addEventListener("visibilitychange", werkBij);
    if (window.visualViewport) window.visualViewport.addEventListener("resize", werkBij);
    werkBij();
})();

// Testversie-lint: klein pill-label linksonder op het startscherm. Wordt in
// #game-container gehangen zodat het meeschaalt; de dekkende quiz-overlays
// (z-index 999) en scherm 2 (z-index 40) bedekken het vanzelf, dus het is
// alleen op het startscherm zichtbaar. pointer-events:none in de CSS.
if (BETA_MODUS) {
    const container = document.getElementById("game-container");
    if (container) {
        const lint = document.createElement("div");
        lint.className = "beta-lint";
        lint.textContent = "TESTVERSIE";
        lint.setAttribute("aria-hidden", "true");
        container.appendChild(lint);
    }
}

// --- Lantaarn linksonder: klikgedrag (alleen met plakboekAan) --------------
// De zone (.donatie-zone; de naam stamt uit de tijd dat hier gedoneerd kon
// worden) staat in de HTML. Zonder plakboekAan doet de lantaarn niets: geen
// gloed, geen handcursor, geen klik. Doneren gaat via Instellingen → Steun de
// Bijbelkidsquiz; bewust geen geldvraag op het scherm van het kind.
// Met plakboekAan is de lantaarn het Bijbelkidsalbum: de zone wordt een knop
// (.album-aan zet in de CSS cursor en gloed aan), een klik opent het album en
// er komt een opschrift onder (zie fase 2 van het plakboek).
(function initAlbumLantaarnZone() {
    const zone = document.getElementById("donatie-zone");
    if (!zone || !plakboekAan) return;

    const t = (typeof NL !== "undefined" && NL.plakboek) || null;
    const naam = t ? t.albumNaam : "Bijbelkidsalbum";
    zone.classList.add("album-aan");
    zone.setAttribute("role", "button");
    zone.tabIndex = 0;
    zone.setAttribute("aria-label", naam);
    zone.title = naam;
    const opschrift = document.createElement("div");
    opschrift.className = "album-opschrift";
    opschrift.setAttribute("aria-hidden", "true");
    opschrift.textContent = naam;
    zone.after(opschrift);

    const activeer = () => openAlbum();
    zone.addEventListener("click", activeer);
    zone.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activeer(); }
    });
})();

// Afstelmodus (?afstel=aan): open meteen de zaal en activeer de afstel-UI.
// Met het plakboek aan blijft het startscherm in beeld, zodat de albumlantaarn
// linksonder bereikbaar is; het paneel staat er dan al wel, en de Schatkamer
// gaat open via zijn gewone zone. Zonder plakboek verandert er niets.
if (afstelModus && plakboekAan) startAfstelOpStartscherm();
else if (afstelModus) openSchatkamer();

function startAfstelOpStartscherm() {
    const zaalEl = document.querySelector("#zaal-scherm .sk-zaal");
    bouwZaal(zaalEl, schatkamerZalen.nt);
    initAfstel(zaalEl);
}

// =========================================================================
// FAKKEL-GLOED — decoratieve, "levende" gloed op de fakkels van het
// startscherm. Volledig additief en decoratief: de laag krijgt in de CSS
// pointer-events:none, dus de klikvakken (.boek-zone, menu-zones) en de
// quizlogica blijven onaangeroerd. De achtergrondafbeelding wordt niet geraakt;
// dit is enkel een extra laag bovenop het toneel.
//
// Posities staan in % van #game-container (net als .boek-zone), zodat ze in
// fullscreen én in het kleinere venster kloppen — nooit vaste vensterpixels.
// Stel de waarden hieronder bij om de gloeden precies op de fakkels te leggen,
// of sleep ze live met ?afstel=aan: bij loslaten wordt de bijgewerkte
// FAKKEL_GLOED-config in de console gelogd, klaar om hier terug te plakken.
// =========================================================================

// --- CONFIG: één regel per fakkel. left/top/grootte in % van het toneel
//     (#game-container); duur/vertraging (seconden) sturen de onregelmatige,
//     niet-synchrone flikkering. Beginwaarden zijn schattingen op de branders;
//     fijn bijschuiven met de getallen hieronder of met ?afstel=aan. ---
const FAKKEL_GLOED = [
    { left: 6,    top: 86.7, grootte: 6, duur: 2.4, vertraging: 0.0 },  // lantaarn linksonder (ongewijzigd)
    { left: 28.1, top: 56.2, grootte: 7, duur: 3.1, vertraging: 0.7 },  // brander links-laag (onderaan de trap)
    { left: 35.1, top: 42.9, grootte: 6, duur: 3.4, vertraging: 0.4 },  // brander links-hoog (boven de balustrade)
    { left: 68.2, top: 56.2, grootte: 7, duur: 2.7, vertraging: 1.3 },  // brander rechts-laag (onderaan de trap)
    { left: 61.9, top: 42.8, grootte: 6, duur: 2.9, vertraging: 1.0 },  // brander rechts-hoog (boven de balustrade)
];

// Gedeelde bouwer: maakt één .fakkel-laag uit een gloed-config en geeft 'm terug.
// Bewust scherm-ONAFHANKELIJK — scherm 1 en scherm 2 delen dezelfde klassen,
// keyframes en reduced-motion-regel (style.css). Per scherm verschilt alléén de
// config die je hier meegeeft; er is geen gedupliceerde flikker-CSS of -logica.
function bouwFakkelLaag(config) {
    const laag = document.createElement("div");
    laag.className = "fakkel-laag";
    laag.setAttribute("aria-hidden", "true");

    config.forEach((f, i) => {
        const gloed = document.createElement("div");
        gloed.className = "fakkel-gloed";
        gloed.style.left = f.left + "%";
        gloed.style.top = f.top + "%";
        gloed.style.setProperty("--fakkel-grootte", f.grootte + "%");
        gloed.style.setProperty("--fakkel-duur", f.duur + "s");
        gloed.style.setProperty("--fakkel-vertraging", f.vertraging + "s");
        gloed.dataset.index = i;

        const vlam = document.createElement("div");
        vlam.className = "vlam";
        gloed.appendChild(vlam);
        laag.appendChild(gloed);
    });

    return laag;
}

(function bouwFakkelGloed() {
    const container = document.getElementById("game-container");
    if (!container) return;

    const laag = bouwFakkelLaag(FAKKEL_GLOED);
    container.appendChild(laag);

    // Afstelmodus (?afstel=aan): de gloeden meedoen in de afstel-UI. De laag
    // krijgt de klasse 'afstel' (CSS: markering + pakbaar); de besturing zit in
    // initFakkelAfstel. Bereikbaar via de knop "Startscherm (fakkels)" in het
    // afstelpaneel (de Schatkamer-overlays worden dan verborgen).
    if (new URLSearchParams(location.search).get("afstel") === "aan") {
        laag.classList.add("afstel");
        initFakkelAfstel(laag, container);
    }
})();

// Afstel-besturing voor de fakkelgloeden — exact dezelfde bediening als de
// trofeeën: slepen = verplaatsen, pijltjes = fijn (Shift = grof), + / - of
// scroll = grootte. Alleen actief als het startscherm zichtbaar is (anders ligt
// een Schatkamer-/scherm-2-overlay eroverheen). Bij elke wijziging verschijnt —
// licht vertraagd, dus zonder spam — een kant-en-klaar FAKKEL_GLOED-blok in de
// console, net als "Exporteer posities" bij de trofeeën.
function initFakkelAfstel(laag, container) {
    const STAP_FIJN = 0.1;       // pijltjes (Shift = 1%)
    const SCHAAL_STAP = 0.2;     // + / - of scroll = grootte (zoals de trofeeën)
    let sel = null;
    let logTimer = null;

    const klem = (v) => Math.max(0, Math.min(100, v));

    // Startscherm zichtbaar = geen Schatkamer-/scherm-2-overlay eroverheen.
    function startschermZichtbaar() {
        const verborgen = (id) => {
            const el = document.getElementById(id);
            return !el || el.style.display === "none";
        };
        const nt2 = document.getElementById("nt-scherm-2");
        return verborgen("zaal-scherm") && verborgen("schatkamer-scherm") &&
               !(nt2 && nt2.classList.contains("zichtbaar"));
    }

    function selecteer(g) {
        if (sel) sel.classList.remove("afstel-geselecteerd");
        sel = g;
        if (sel) sel.classList.add("afstel-geselecteerd");
    }

    function wijzigGrootte(g, delta) {
        const huidig = parseFloat(g.style.getPropertyValue("--fakkel-grootte")) || 8;
        g.style.setProperty("--fakkel-grootte", Math.max(1, huidig + delta).toFixed(1) + "%");
    }

    // Debounce: meld de config kort na de laatste wijziging (drag-loslaten,
    // toets of scroll), zodat de console niet volloopt.
    function meldConfig() {
        clearTimeout(logTimer);
        logTimer = setTimeout(() => console.log(bouwFakkelConfigTekst()), 350);
    }

    // --- slepen = verplaatsen ---
    laag.addEventListener("pointerdown", (e) => {
        if (!startschermZichtbaar()) return;
        const g = e.target.closest(".fakkel-gloed");
        if (!g) return;
        e.preventDefault();
        selecteer(g);
        const r = container.getBoundingClientRect();
        const startL = parseFloat(g.style.left), startT = parseFloat(g.style.top);
        const muisX = e.clientX, muisY = e.clientY;
        let gesleept = false;
        function beweeg(ev) {
            gesleept = true;
            const dx = (ev.clientX - muisX) / r.width * 100;
            const dy = (ev.clientY - muisY) / r.height * 100;
            g.style.left = klem(startL + dx).toFixed(1) + "%";
            g.style.top  = klem(startT + dy).toFixed(1) + "%";
        }
        function los() {
            document.removeEventListener("pointermove", beweeg);
            document.removeEventListener("pointerup", los);
            if (gesleept) meldConfig();
        }
        document.addEventListener("pointermove", beweeg);
        document.addEventListener("pointerup", los);
    });

    // --- scrollwiel = grootte ---
    laag.addEventListener("wheel", (e) => {
        if (!startschermZichtbaar()) return;
        const g = e.target.closest(".fakkel-gloed");
        if (!g) return;
        e.preventDefault();
        selecteer(g);
        wijzigGrootte(g, e.deltaY < 0 ? SCHAAL_STAP : -SCHAAL_STAP);
        meldConfig();
    }, { passive: false });

    // --- toetsenbord: pijltjes = verplaatsen, + / - = grootte ---
    document.addEventListener("keydown", (e) => {
        if (!sel || !startschermZichtbaar()) return;
        const stap = e.shiftKey ? 1 : STAP_FIJN;
        const x = parseFloat(sel.style.left), y = parseFloat(sel.style.top);
        let raak = true;
        if (e.key === "ArrowLeft")       sel.style.left = klem(x - stap).toFixed(1) + "%";
        else if (e.key === "ArrowRight") sel.style.left = klem(x + stap).toFixed(1) + "%";
        else if (e.key === "ArrowUp")    sel.style.top  = klem(y - stap).toFixed(1) + "%";
        else if (e.key === "ArrowDown")  sel.style.top  = klem(y + stap).toFixed(1) + "%";
        else if (e.key === "+" || e.key === "=") wijzigGrootte(sel,  SCHAAL_STAP);
        else if (e.key === "-" || e.key === "_") wijzigGrootte(sel, -SCHAAL_STAP);
        else raak = false;
        if (raak) { e.preventDefault(); meldConfig(); }
    });
}

// Bouwt de huidige gloed-posities als kant-en-klaar FAKKEL_GLOED-blok (string).
// Gebruikt door de console-melding én door "Exporteer posities" in het paneel.
function bouwFakkelConfigTekst() {
    // Alléén scherm 1's laag (directe kind van #game-container); scherm 2's
    // gloedlaag zit ín #nt-scherm-2 en mag deze afstel-export niet kapen.
    const laag = document.querySelector("#game-container > .fakkel-laag");
    if (!laag) return "";
    const regels = [...laag.querySelectorAll(".fakkel-gloed")].map((g) => {
        const left = parseFloat(g.style.left);
        const top = parseFloat(g.style.top);
        const grootte = parseFloat(g.style.getPropertyValue("--fakkel-grootte"));
        const duur = parseFloat(g.style.getPropertyValue("--fakkel-duur"));
        const vertraging = parseFloat(g.style.getPropertyValue("--fakkel-vertraging"));
        return `    { left: ${left}, top: ${top}, grootte: ${grootte}, duur: ${duur}, vertraging: ${vertraging} },`;
    });
    return "// Fakkelgloed — vervang FAKKEL_GLOED in script.js:\nconst FAKKEL_GLOED = [\n" +
           regels.join("\n") + "\n];";
}

// =========================================================================
// WOLKENLAAG — trage, driftende wolken in de bovenste hemelband van het
// startscherm. Zelfde opzet als de fakkelgloed: een decoratieve laag
// (pointer-events:none) die config-gestuurd wordt opgebouwd, plus een eigen
// afstelmodus. Puur cosmetisch; raakt de spel-/quizlogica niet.
//
// Posities/maten staan in % (breedte in % van het toneel, top in % van de
// band-hoogte), zodat ze in fullscreen én in het kleinere venster kloppen. Stel
// live af met ?wolken=aan: per wolk de PNG, driftsnelheid, hoogte en opacity,
// en exporteer het bijgewerkte WOLKEN-blok om hier terug te plakken.
// =========================================================================

// --- CONFIG: één regel per wolk. png = welke images/wolk<N>.webp (1..5),
//     top = verticale positie (% van de toneelHOOGTE), breedte = % van het
//     toneel, duur = driftsnelheid in seconden (groter = trager), vertraging
//     schuift de startpositie in de cyclus (negatief = al onderweg), opacity
//     0..1. Verschillende snelheden/opacity geven parallax/diepte.
//
//     De wolkenlaag beslaat nu het hele toneel (geen smalle band/masker meer):
//     de voorgrondlaag (.voorgrond) dekt de wolken af behalve waar lucht is.
//     Daarom driften de wolken over de VOLLE breedte — óók rechts boven de
//     prijzenkast — en hoeven ze alleen verticaal in de open hemel (top ~2..28%)
//     te blijven om mooi uit te komen; lager belanden ze toch achter de
//     voorgrond. ---
const WOLKEN = [
    // Zeven wolken, verticaal gespreid over de hemel. De (negatieve) vertragingen
    // zijn zo gekozen dat er al meerdere wolken in beeld staan op t=0 — zo is de
    // hemel bij binnenkomst meteen gevuld i.p.v. leeg met één langzaam opkomende
    // wolk. Verschillende duur/opacity geven parallax/diepte.
    // Duur/vertraging horen bij de nieuwe, volledige oversteek (zie bouwWolken:
    // elke wolk reist nu van buiten beeld links tot buiten beeld rechts). De duur
    // is zó gekozen dat de schermsnelheid overeenkomt met de eerdere drift; de
    // (negatieve) vertragingen zetten op t=0 meerdere wolken verspreid over de breedte.
    // Verticaal gespreid over de HELE open hemel — boven én beneden. De
    // herstelde voorgrond is transparant tot ~38% hoogte, dus lage wolken (top
    // 15..22%) drijven zichtbaar in de stadband, achter de verre gebouwen; hoge
    // wolken (negatieve top) schijnen langs de schone bovenrand (de laag is
    // overflow:hidden, dus de wolk klipt daar netjes). Alle vijf PNG's (wolk1..5)
    // in gebruik; wolk1 en wolk5 elk tweemaal voor rustige variatie.
    { png: 1, top: -17, breedte: 26, duur: 50, vertraging: -30, opacity: 0.8  },
    { png: 3, top:  -7, breedte: 20, duur: 62, vertraging:  -8, opacity: 0.7  },
    { png: 5, top:   2, breedte: 22, duur: 56, vertraging: -45, opacity: 0.7  },
    { png: 2, top:   8, breedte: 18, duur: 66, vertraging: -18, opacity: 0.72 },
    { png: 1, top:  15, breedte: 16, duur: 48, vertraging: -22, opacity: 0.72 },
    { png: 4, top:  18, breedte: 17, duur: 70, vertraging: -38, opacity: 0.7  },
    { png: 5, top:  22, breedte: 20, duur: 54, vertraging: -52, opacity: 0.7  },
];

// Bouwt één wolken-laag (een .wolken-laag-div met .wolk-img's) uit een config.
// Herbruikbaar per scherm via 'prefix' (uniek per scène), zodat scherm 1 en
// scherm 2 elk hun eigen laag + keyframes hebben zonder naambotsing.
//
// VERHARDING tegen "stilvallende" wolken: elke wolk krijgt een EIGEN, letterlijk
// genoemde @keyframes met VASTE begin-/eindwaarden (geen var() meer ín de
// keyframe). Een var() binnen @keyframes wordt door sommige engines pas ná het
// cascaderen gesubstitueerd en kan dan stilvallen; door de x0/x1-waarden hier in
// JS uit te rekenen en als letterlijke percentages in de keyframe te gieten, is
// de animatie volledig standaard CSS en kan ze niet meer door late substitutie
// vastlopen. De keyframes komen in één <style> in <head>. Geeft de laag terug.
function bouwWolkenLaag(config, prefix) {
    const laag = document.createElement("div");
    laag.className = "wolken-laag";
    laag.setAttribute("aria-hidden", "true");

    let keyframeCss = "";
    config.forEach((w, i) => {
        const img = document.createElement("img");
        img.className = "wolk";
        img.src = "images/wolk" + w.png + ".webp";
        img.alt = "";
        img.style.setProperty("--wolk-top", w.top + "%");
        img.style.setProperty("--wolk-breedte", w.breedte + "%");
        img.style.setProperty("--wolk-duur", w.duur + "s");
        img.style.setProperty("--wolk-vertraging", w.vertraging + "s");
        img.style.setProperty("--wolk-opacity", w.opacity);

        // Begin-/eindtranslatie voor de drift, berekend uit de breedte. translateX
        // is relatief aan de eigen breedte van de wolk; door x0/x1 per wolk te
        // bepalen maakt élke wolk dezelfde reis over het scherm: van net buiten
        // de linkerrand (rechterrand van de wolk op −marge) tot net buiten de
        // rechterrand (linkerrand van de wolk op 100%+marge). Zo komen wolken de
        // hele breedte door — óók achter de prijzenkast — en springen ze pas
        // buiten beeld terug (geen zichtbare plop). marge = 5% van het toneel.
        const wFrac = w.breedte / 100;
        const marge = 0.05;
        const x0 = -100 - (100 * marge) / wFrac;   // linkerrand: wolk volledig links buiten beeld
        const x1 = (100 * (1 + marge)) / wFrac;     // rechterrand: wolk volledig rechts buiten beeld
        // --wolk-x0/x1 blijven als variabele staan (afstel/export leest ze niet,
        // maar ze documenteren de reis en dienen als fallback voor de gedeelde
        // keyframe in style.css). De daadwerkelijke drift loopt via de letterlijke
        // keyframe hieronder.
        img.style.setProperty("--wolk-x0", x0.toFixed(1) + "%");
        img.style.setProperty("--wolk-x1", x1.toFixed(1) + "%");

        const animName = "wolkDrift-" + prefix + i;
        keyframeCss +=
            "@keyframes " + animName + " { from { transform: translateX(" +
            x0.toFixed(1) + "%); } to { transform: translateX(" +
            x1.toFixed(1) + "%); } }\n";
        img.style.animationName = animName;   // overschrijft de var()-keyframe uit style.css

        img.dataset.index = i;
        img.dataset.png = w.png;
        laag.appendChild(img);
    });

    if (keyframeCss) {
        const styleEl = document.createElement("style");
        styleEl.className = "wolk-keyframes";
        styleEl.dataset.prefix = prefix;
        styleEl.textContent = keyframeCss;
        document.head.appendChild(styleEl);
    }

    return laag;
}

(function bouwWolken() {
    const container = document.getElementById("game-container");
    if (!container) return;

    const laag = bouwWolkenLaag(WOLKEN, "s1-");
    container.appendChild(laag);

    // Afstelmodus (?wolken=aan): bouw het bedieningspaneel rechtsboven.
    if (new URLSearchParams(location.search).get("wolken") === "aan") {
        initWolkenAfstel(laag);
    }
})();

// --- Scherm 2 (#nt-scherm-2): dezelfde levende hemel als scherm 1 (Optie A) ---
// Scherm 2 krijgt dezelfde drie-laags hemel als scherm 1, áchter de NT-inhoud:
// een achtergrondplaat → een EIGEN wolken-laag (prefix "s2-", dus eigen
// letterlijke keyframes, geen naambotsing met scherm 1) → een transparante
// voorgrond. Alles in één wrapper (.nt2-hemel) met een eigen stapelcontext
// (z-index 0), zodat de hemel volledig onder de NT-boeken (z-index 1) en pijlen
// (z-index 5) blijft. Volgorde gegarandeerd door de append-volgorde + de
// bestaande z-index van .wolken-laag (2) en .voorgrond (3).
//
// BELANGRIJK — eigen platen voor scherm 2 (NIET die van scherm 1):
// Scherm 2 krijgt de DIEPBLAUWE AVONDHEMEL van scherm 1. De scherm-1-platen
// hebben echter de evangelie-boeken + gevulde prijzenkast INGEBAKKEN; die
// dubbelden achter de losse NT-boeken/NT-kast. Daarom:
//   - bg  = startschermzonderwolken.webp   (scherm 1's avondscène = avondhemel)
//   - voorgrond = voorgrond_scherm2_transparante_lucht.webp
//                 (KOPIE van de avond-voorgrond met de 4 evangelie-boeken
//                  weg-geïnpaint; lucht blijft transparant)
// De gevulde kast hoeft niet gepoetst: de NT-kast (nt2-kast) dekt die af. De
// gedeelde scherm-1-voorgrond (voorgrond_transparante_lucht.webp) blijft
// ONAANGEROERD — er is op een kopie gewerkt.
(function bouwWolkenScherm2() {
    const scherm2 = document.getElementById("nt-scherm-2");
    if (!scherm2) return;

    const hemel = document.createElement("div");
    hemel.className = "nt2-hemel";
    hemel.setAttribute("aria-hidden", "true");

    const bg = document.createElement("img");
    bg.className = "nt2-hemel-bg";
    // ?v=N hieronder is de PLATEN-teller met een eigen ritme: alleen omhoog als
    // de plaat echt is vervangen, nooit samen met de teller van style.css /
    // lang/nl.js / script.js. Volledige toelichting in index.html <head>.
    bg.src = "images/startschermzonderwolken.webp?v=3";   // avondhemel (scherm 1's scène)
    bg.alt = "";

    const laag = bouwWolkenLaag(WOLKEN, "s2-");

    const voor = document.createElement("img");
    voor.className = "voorgrond";          // hergebruikt de bestaande voorgrond-stijl (z-index 3)
    zetBronNaStart(voor, "images/voorgrond_scherm2_transparante_lucht.webp?v=3");  // avondplaat, boeken weg-geïnpaint, lucht transparant, muzieknootje weg (tools/embleem_weg_scherm2.py) (?v= = platen-teller)
    voor.alt = "";

    hemel.appendChild(bg);
    hemel.appendChild(laag);
    hemel.appendChild(voor);

    // Fakkel-gloed: scherm 2 staat op HETZELFDE lege podium als scherm 1 (zelfde
    // branders/lantaarn in de architectuur), dus exact dezelfde vijf gloedpunten
    // — identieke coördinaten, grootte, tempo én vertraging (incl. de lantaarn
    // linksonder met eigen instellingen). De desync tussen de punten (per punt
    // andere duur/vertraging) gaat één-op-één mee via dezelfde FAKKEL_GLOED-config.
    // Ná de voorgrond geplaatst: op z-index 4 bínnen deze hemel (boven de
    // architectuur), maar onder de NT-boeken (z-index 1) en pijlen (z-index 5) van
    // scherm 2. Strikt gescoped: de laag zit ín #nt-scherm-2, erft pointer-events:
    // none van .fakkel-laag, en is dus onzichtbaar/niet-klikbaar zodra scherm 2
    // verborgen is (visibility:hidden) — geen overlay of klikvak op andere schermen.
    const fakkels = bouwFakkelLaag(FAKKEL_GLOED);
    hemel.appendChild(fakkels);

    // Vooraan in #nt-scherm-2 zetten, vóór de NT-inhoud, zodat de hemel erachter ligt.
    scherm2.insertBefore(hemel, scherm2.firstChild);
})();

// Afstel-besturing voor de wolken (?wolken=aan). Anders dan de fakkels (die je
// sleept) bewegen de wolken, dus stellen we ze af via een paneel met schuiven:
// per wolk de PNG (1..5), driftsnelheid, verticale positie en opacity. Elke
// wijziging past meteen de live CSS-variabelen aan. "Exporteer instellingen"
// drukt het bijgewerkte WOLKEN-blok af (in het paneel én in de console).
function initWolkenAfstel(laag) {
    const wolken = [...laag.querySelectorAll(".wolk")];

    const paneel = document.createElement("div");
    paneel.id = "wolken-paneel";

    let html = "<strong>WOLKEN-AFSTELMODUS</strong>";
    wolken.forEach((img, i) => {
        const top = parseFloat(img.style.getPropertyValue("--wolk-top"));
        const duur = parseFloat(img.style.getPropertyValue("--wolk-duur"));
        const opac = parseFloat(img.style.getPropertyValue("--wolk-opacity"));
        const png = img.dataset.png;

        let pngKnoppen = "";
        for (let n = 1; n <= 5; n++) {
            pngKnoppen += '<button type="button" data-wolk="' + i + '" data-png="' + n +
                '" class="' + (String(n) === String(png) ? "actief" : "") + '">' + n + "</button>";
        }

        html +=
            '<div class="wolk-rij">' +
            '<div class="wolk-kop">Wolk ' + (i + 1) + "</div>" +
            '<label>PNG (wolk&lt;N&gt;.png)</label>' +
            '<div class="wolk-png-keuze">' + pngKnoppen + "</div>" +
            '<label>Driftsnelheid: <span id="w-duur-val-' + i + '">' + duur + "</span>s (groter = trager)</label>" +
            '<input type="range" min="15" max="220" step="1" value="' + duur + '" data-wolk="' + i + '" data-veld="duur">' +
            '<label>Verticale positie: <span id="w-top-val-' + i + '">' + top + "</span>% van de hoogte</label>" +
            '<input type="range" min="0" max="100" step="1" value="' + top + '" data-wolk="' + i + '" data-veld="top">' +
            '<label>Opacity: <span id="w-opac-val-' + i + '">' + opac + "</span></label>" +
            '<input type="range" min="0" max="1" step="0.05" value="' + opac + '" data-wolk="' + i + '" data-veld="opacity">' +
            "</div>";
    });

    html +=
        '<div class="wolk-knoppen">' +
        '<button type="button" class="hoofdknop" id="wolken-export">Exporteer instellingen</button>' +
        "</div>" +
        '<textarea id="wolken-uitvoer" readonly style="display:none"></textarea>';

    paneel.innerHTML = html;
    document.body.appendChild(paneel);

    // PNG-keuze: wissel de bron en markeer de actieve knop.
    paneel.querySelectorAll(".wolk-png-keuze button").forEach((knop) => {
        knop.addEventListener("click", () => {
            const i = +knop.dataset.wolk;
            const n = knop.dataset.png;
            const img = wolken[i];
            img.src = "images/wolk" + n + ".webp";
            img.dataset.png = n;
            // Actieve markering binnen deze rij verzetten.
            knop.parentElement.querySelectorAll("button").forEach((b) => b.classList.remove("actief"));
            knop.classList.add("actief");
        });
    });

    // Schuiven: pas de live CSS-variabele direct aan en werk het labelgetal bij.
    paneel.querySelectorAll('input[type="range"]').forEach((schuif) => {
        schuif.addEventListener("input", () => {
            const i = +schuif.dataset.wolk;
            const veld = schuif.dataset.veld;
            const img = wolken[i];
            const v = schuif.value;
            if (veld === "duur") {
                img.style.setProperty("--wolk-duur", v + "s");
                document.getElementById("w-duur-val-" + i).textContent = v;
            } else if (veld === "top") {
                img.style.setProperty("--wolk-top", v + "%");
                document.getElementById("w-top-val-" + i).textContent = v;
            } else if (veld === "opacity") {
                img.style.setProperty("--wolk-opacity", v);
                document.getElementById("w-opac-val-" + i).textContent = v;
            }
        });
    });

    // Exporteer: toon het kant-en-klare WOLKEN-blok in het paneel én de console.
    paneel.querySelector("#wolken-export").addEventListener("click", () => {
        const tekst = bouwWolkenConfigTekst(laag);
        const uit = paneel.querySelector("#wolken-uitvoer");
        uit.style.display = "block";
        uit.value = tekst;
        uit.select();
        console.log(tekst);
    });
}

// Bouwt de huidige wolk-instellingen als kant-en-klaar WOLKEN-blok (string),
// gebruikt door "Exporteer instellingen". Leest per wolk de live waarden uit de
// DOM (png + CSS-variabelen), zodat de export exact weergeeft wat je ziet.
function bouwWolkenConfigTekst(laag) {
    laag = laag || document.querySelector(".wolken-laag");
    if (!laag) return "";
    const regels = [...laag.querySelectorAll(".wolk")].map((img) => {
        const png = img.dataset.png;
        const top = parseFloat(img.style.getPropertyValue("--wolk-top"));
        const breedte = parseFloat(img.style.getPropertyValue("--wolk-breedte"));
        const duur = parseFloat(img.style.getPropertyValue("--wolk-duur"));
        const vertraging = parseFloat(img.style.getPropertyValue("--wolk-vertraging"));
        const opacity = parseFloat(img.style.getPropertyValue("--wolk-opacity"));
        return `    { png: ${png}, top: ${top}, breedte: ${breedte}, duur: ${duur}, vertraging: ${vertraging}, opacity: ${opacity} },`;
    });
    return "// Wolken — vervang WOLKEN in script.js:\nconst WOLKEN = [\n" +
           regels.join("\n") + "\n];";
}
