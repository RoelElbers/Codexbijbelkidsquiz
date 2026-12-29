# Projectinstructies — Bijbelkidsquiz

Vaste conventies van dit project. Volg ze zonder er per sessie naar te vragen.

## Gedragsafspraken

**Noem openstaande punten niet ongevraagd.** `kladblok/wachtlijst.md` houdt bij
wat er nog ligt; nieuwe punten worden daar aan toegevoegd zodra ze opkomen, en
een punt wordt eruit gehaald in dezelfde commit waarin het wordt afgerond. Sluit
een antwoord niet af met een opsomming van wat er nog openstaat, tenzij er
expliciet naar gevraagd wordt. Meld wel altijd wat er in de huidige opdracht is
afgeweken, mislukt of opgevallen — dat hoort bij het werk zelf.

**Opdrachten letterlijk uitvoeren; wat opvalt melden, niet zelf wijzigen.**
Opdrachten worden vaak in Claude (chat) opgesteld en hier als tekst geplakt.
Voer ze letterlijk uit. Klopt er inhoudelijk iets niet — een bijbelplaats die
de bewering in de uitleg niet draagt, een antwoord dat schuurt met de uitleg —
meld dat dan na afloop onder **"Opgevallen (niet aangepast)"**, met een
concreet voorstel, en wijzig het niet ongevraagd. Of het wordt aangepast, is
een eigen beslissing en een eigen opdracht. Zo ving de controle bij Galaten
G2 dat Handelingen 13:5 over één stad gaat (Salamis), terwijl de uitleg "in
elke nieuwe stad" zegt; Handelingen 17:2 noemt het als Paulus' gewoonte.

**Werkstand:** `kladblok/werkstand.md` bevat de overdracht tussen werkdagen. Bij
het begin van een sessie tonen; bij 'werkstand opslaan' de aangeleverde tekst
erin zetten (vorige stand vervangen) en committen.

kladblok/ideeen.md bevat ideeën voor later. Noem ze als Roel vraagt wat er nog ligt of wat er nog gedaan moet worden.

## Commits

- **Geen `Co-Authored-By`-trailer.** Deze repository gebruikt die conventie niet.
  Voeg hem aan geen enkele commit toe.
- **Rechtstreeks op `main`.** Geen feature-branches, geen pull requests.
- **Eén milestone per commit.** Niet meerdere losse wijzigingen samen.
- Schrijf het commitbericht naar een tijdelijk bestand en gebruik
  `git commit -F <bestand>`, zodat er geen editor nodig is.
- **Vóór elke push eerst tonen welke commits er meegaan:**
  `git log origin/main..HEAD --oneline`. Zit er een commit bij die niet in de
  huidige opdracht is gemaakt, vraag dan eerst of die mee mag, en push pas
  daarna. Er wordt soms in twee vensters tegelijk gewerkt, en een push neemt
  alles mee wat er op `main` klaarstaat, ook commits uit een ander venster of
  commits waarbij eerder "niet pushen" is gezegd.
- **Nooit bankgegevens (IBAN, rekeningnummers), wachtwoorden, API-sleutels of
  tokens (Mollie, Forminit, GitHub) in de repo zetten.** De repository is
  openbaar en de hele map wordt via GitHub Pages gepubliceerd; alles wat
  gecommit wordt, is voor iedereen leesbaar, ook in de geschiedenis. Zulke
  gegevens horen alleen in de instellingen van de betreffende dienst.

## Cache-buster in `index.html`

`style.css`, `lang/nl.js`, `ontdekken-inhoud.js` en `script.js` dragen **samen
één nummer** en gaan **altijd samen omhoog**, ook als er maar één van de vier is
gewijzigd. Nooit per bestand ophogen, nooit terug in nummer. Lees de huidige
stand uit `index.html` zelf (in `<head>` voor de stylesheet, onderaan `<body>`
voor de drie scripts).

`ontdekken-inhoud.js` staat bewust vóór `script.js`: `ontdekRubrieken` verwijst
naar de constanten uit dat bestand.

De favicons in `icons/` hebben een **eigen teller** en staan hier los van; die
niet meebumpen.

### Avatarteller — ander ophoogmoment

De avatarportretten in `images/Avatars/` dragen een **eigen `?v=`-teller**,
los van de cache-buster hierboven. Let op het verschil in ophoogmoment:

| teller | gaat omhoog zodra |
| --- | --- |
| cache-buster | `style.css`, `lang/nl.js`, `ontdekken-inhoud.js` of `script.js` wijzigt |
| **avatarteller** | **een bestand in `images/Avatars/` wijzigt** |

Ze liften dus niet met elkaar mee. Een nieuwe render verandert niets aan de
code, en een codewijziging verandert niets aan de portretten.

**Waarom hij er is.** Een avatar houdt zijn bestandsnaam wanneer het portret
wordt vervangen — `avatar-rebekka.webp` blijft `avatar-rebekka.webp`. De URL
verandert dan niet, dus een bezoeker die het oude portret in zijn
browsercache heeft, blijft dat zien tot de HTTP-cache van dat bestand
verloopt. De teller maakt de URL wél nieuw.

**Dertien plekken, allemaal tegelijk.** Blijft er één achter, dan ziet de
bezoeker in het ene scherm het nieuwe portret en in het andere het oude. Dat
is bij testen niet te betrappen, want dan is de cache toch vers.

```
index.html   het startschermportret (avatarframe linksboven)
index.html   de tien keuzeknoppen (Nieuw spel)
script.js    const AVATAR_VERSIE
script.js    updateAvatarWeergave()
script.js    de spelerkiezer
```

De twee plekken in `script.js` lezen `AVATAR_VERSIE`; in `index.html` staat
het nummer elf keer voluit. Zoek op `Avatars/` in beide bestanden, dat vindt
ze alle dertien (plus de toelichtingen in commentaar). De toelichting bij
de teller staat ook boven in `index.html`, naast die van de scèneplaten.

### Albumteller — net als de avatarteller

De afbeeldingen van het Bijbelkidsalbum in `images/album/` (`achtergrond.webp`,
`boek.webp`, `boek-open.webp`, `kaft-voor.webp` en `lantaarn-terug.webp`) en de
plaatjes van de albumpagina's (de brede in `images/album/plaatjes-breed/` en
hun kleine versies in `images/album/plaatjes-breed-klein/`) dragen ook een
**eigen `?v=`-teller**, los van de cache-buster en los van de avatarteller.

| teller | gaat omhoog zodra |
| --- | --- |
| **albumteller** | **een bestand in `images/album/` wijzigt** |

Zelfde reden als bij de avatars: een nieuwe plaat houdt zijn bestandsnaam, dus
zonder ophoging blijft een bezoeker de oude uit zijn browsercache zien.

**Acht plekken, altijd samen.** `boek-open.webp` staat er drie keer in: het
hele open boek, de rechterhelft en de achterkant van de kaft (de linkerhelft).
De plaatjes van de pagina's hebben samen één plek: `albumBeeld()` plakt
`ALBUM_VERSIE` achter elk plaatje uit `albumHoofdstukken`, zowel achter de
kleine versie in het boek als achter de brede in het venster. Een nieuw
plaatje krijgt dus vanzelf de teller mee.

```
style.css    achtergrond.webp (.album-zaal)
index.html   boek.webp (data-src van .album-boek)
index.html   lantaarn-terug.webp (de Terug-lantaarn linksonder)
index.html   boek-open.webp (data-src van .album-open)
index.html   boek-open.webp (de rechterhelft, .album-open-rechts)
index.html   kaft-voor.webp (voorkant van de kaft)
index.html   boek-open.webp (achterkant van de kaft)
script.js    const ALBUM_VERSIE (de plaatjes van albumHoofdstukken)
```

Zoek op `images/album/` in `index.html` en `style.css` en op `ALBUM_VERSIE` in
`script.js`; dat vindt ze alle acht (plus de toelichtingen in commentaar).
De toelichting staat ook boven in `index.html`, naast die van de avatars.

### Platenteller — de scèneplaten van het startscherm

De grote scèneplaten van het startscherm (`startschermzonderwolken.webp`,
`voorgrond_transparante_lucht.webp` en `voorgrond_scherm2_transparante_lucht.webp`
in `images/`) dragen ook een **eigen `?v=`-teller**, los van de cache-buster,
de avatarteller en de albumteller.

| teller | gaat omhoog zodra |
| --- | --- |
| **platenteller** | **een van de scèneplaten echt wordt vervangen** |

Zelfde reden als bij de avatars: een nieuwe plaat houdt zijn bestandsnaam.
De platen zijn groot (samen ruim 1 MB), dus nooit meeliften met een andere
teller: een onnodige ophoging laat elke bezoeker ze opnieuw downloaden.

**Per plaat, niet per groep.** Een plaat die niet verandert, houdt zijn eigen
nummer. Bij `?v=3` (19 nov 2026) zijn alleen `startschermzonderwolken.webp`
en `voorgrond_transparante_lucht.webp` vervangen;
`voorgrond_scherm2_transparante_lucht.webp` bleef toen op `?v=2` en ging op
29 dec 2026 naar `?v=3`, toen ook daar het nootje eruit ging. Dezelfde plaat
draagt wél overal precies dezelfde URL, anders laadt de browser hem dubbel.

**Vijf plekken:**

```
style.css    startschermzonderwolken.webp (#game-container)
index.html   startschermzonderwolken.webp (wachtOpBestanden in het laadscherm)
index.html   voorgrond_transparante_lucht.webp (img.voorgrond)
script.js    startschermzonderwolken.webp (scherm 2, de avondhemel)
script.js    voorgrond_scherm2_transparante_lucht.webp (scherm 2)
```

Zoek op de bestandsnamen in `index.html`, `style.css` en `script.js`; dat
vindt ze alle vijf (plus de toelichtingen in commentaar). De toelichting staat
ook boven in `index.html` (DERDE, LOSSE TELLER).

**Het muzieknootje-embleem is eruit gehaald.** Het geschilderde embleem
rechtsboven is uit alle drie de platen gehaald, met twee scripts:

- `tools/embleem_weg.py`: `startschermzonderwolken.webp` en
  `voorgrond_transparante_lucht.webp`
- `tools/embleem_weg_scherm2.py`: `voorgrond_scherm2_transparante_lucht.webp`

Wordt een plaat ooit opnieuw geëxporteerd uit een oud bronbestand, dan komt
het nootje terug: draai dan alleen het script van die plaat (één keer, op de
plaat mét embleem) en hoog de platenteller van die plaat op. Draai
`embleem_weg.py` niet als maar één van zijn twee platen nieuw is: het bewerkt
ze allebei, ook de plaat die al schoon is.

## Vervangingen in `script.js`

Tekstvervangingen in `script.js` gaan via een **Python-script met een
exact-match vervanging en `assert c == 1`**, niet met de hand en niet met een
losse zoek-vervangactie. Zo is gegarandeerd dat precies één plek wordt geraakt.

```python
c = tekst.count(OUD)
assert c == 1, "verwacht 1 treffer, gevonden %d" % c
```

## Vragen

Een vraag eindigt nooit op een losstaand vraagwoord ('Wat?', 'Wie?').
De vraagzin wordt altijd volledig uitgeschreven, zodat het kind precies
weet waar de vraag naar zoekt.

Het gaat om deze vraagwoorden, hoofdletterongevoelig:

> Wat, Wie, Wiens, Wier, Waar, Waarom, Waarheen, Waarmee, Waarvoor,
> Waarvan, Waardoor, Waarover, Waarnaartoe, Hoe, Hoelang, Hoeveel,
> Wanneer, Welke, Welk

De controle kijkt naar de **slotzin**: alles na het laatste zinseinde
(`.` `:` `;` `!` `?` `—` `–`), of de hele vraag als dat er niet is.
Bestaat die slotzin uit niets anders dan één of meer *blokjes*, dan is de
vraag niet af. Een blokje is een vraagwoord met hooguit één voorzetsel
ervoor; tussen twee blokjes staat witruimte, eventueel met een komma, 'en'
of 'of' ertussen.

> aan, bij, door, in, met, na, naar, om, op, over, tot, tussen, uit, van,
> voor, zonder

Dus deze mogen geen van alle:

> `... zeiden iets tegen hen. Wat?` — `... spaarden geld op. Waarvoor?`
> `... voor iemand kunt doen. Voor wie?` — `... naar het andere. Van welk
> naar welk?` — `Met wie en waarom?` — `Wie, wat, waar?`

Een volledige zin die toevallig op een vraagwoord eindigt mag wél: `Paulus
zegt: doe alles in de naam van wie?` is goed, want daar hoort het kind
precies wat er gevraagd wordt. Zodra er buiten de blokjes nog een gewoon
woord in de slotzin staat, slaat de controle niet aan — `Van welk rijk naar
welk rijk gingen zij?` is dus in orde. Woorden die toevallig op een
vraagwoord eindigen ('zowat?', 'vanwaar?') slaan evenmin aan.

**`controleer-consistentie.py` controleert hierop** (sectie 9), over
`vragenData` en over de losse pools `verborgenSchatVragen` en
`metgezellenVragen`. Een treffer is een PROBLEEM, geen waarschuwing: de
exitcode wordt 1.

### Aanvulzinnen worden uitgeschreven

Een vraag bevat **altijd een volledige vraagzin en eindigt op een vraagteken**.
Een aanvulzin die op een beletselteken `…` eindigt is geen vraag: het kind
krijgt dan een half afgemaakte zin in plaats van iets wat het gevraagd wordt.
Zo'n zin wordt uitgeschreven tot een echte vraag.

Een beletselteken **middenin** mag wel, mits er een echte vraagzin op volgt —
het citaat mag onaf zijn, de vraag erover niet:

> `Paulus schrijft: "Het leven is voor mij Christus…" Hoe vult hij die zin aan?`

Wordt een aanvulzin uitgeschreven, dan **wijzigen de antwoorden mee**, want die
sluiten grammaticaal aan op de oude, onafgemaakte zin. Met `antwoorden` wijzigt
dus ook `correct` mee. `bijbelplaats` blijft ongewijzigd.

> was: `Paulus zegt: wat je ook doet, doe het…` — antwoorden `["in liefde", …]`
> wordt: `Paulus zegt dat het bij alles wat je doet om één ding gaat. Waar
> gaat het hem om?` — antwoorden `["Dat je het in liefde doet", …]`

### Rechte aanhalingstekens

Aanhalingstekens in `vraag`, `antwoorden`, `correct` en `uitleg` zijn **altijd
recht** (in JavaScript geschreven als `\"`), nooit krullend (`“ ” ‘ ’`).
Krullende tekens zijn ooit ingeslopen door tekst uit Word en uit chats te
plakken. Ze zijn slecht doorzoekbaar — een grep op een citaat vindt dan de ene
vraag wel en de andere niet — en een enkel aanhalingsteken rond één
antwoordoptie kan de aandacht trekken.

Pools worden hierop bijgewerkt **op het moment dat ze inhoudelijk worden
doorgelopen**, niet in één grote schoonmaakactie.

Het beletselteken (`…`) en gedachtestreepjes (`—`) blijven wél staan; die zijn
bewust gebruikt.

### Hoofdletter bij verwijzingen naar God, Jezus en de Heilige Geest

Een voornaamwoord dat naar God, Jezus of de Heilige Geest verwijst, krijgt een
**hoofdletter**. Dat geldt overal waar spelers tekst zien: `script.js`
(`vraag`, `antwoorden`, `correct`, `uitleg`), `ontdekken-inhoud.js`,
`lang/nl.js` en de HTML-pagina's.

- `hij`, `hem` → `Hij`, `Hem`
- bezittelijk `zijn` → `Zijn` (`Zijn leerlingen`, `Zijn dood`)
- wederkerend `zich`, `zichzelf` → `Zich`, `Zichzelf` (`Jezus liet Zich zien`,
  `God houdt Zich aan wat Hij beloofd heeft`, `het Lam dat Zichzelf gaf`)

Die laatste regel volgt de lijn van de SV/HSV, niet die van de NBV. Het is een
eigen, bewuste keuze van de game, in lijn met `Hij`/`Hem`/`Zijn`. Hij geldt
alleen als het wederkerend voornaamwoord naar God, Jezus of de Heilige Geest
verwijst; `zich` bij mensen, dingen of `het woord van de Heer` blijft klein.

**Wat er níet onder valt.** Hier gaat het bij het nalopen het vaakst mis:

- het **werkwoord** `zijn` — `ze zijn blij`, `moet zijn`, `geroepen zijn`. Dit
  is veruit de grootste groep valse treffers; let er extra op.
- **zelfstandige naamwoorden** krijgen alleen een hoofdletter als het een
  titel of naam is voor God of Jezus: `de Vader`, `de Zoon`, `de Zoon van God`,
  `de Heer`. Algemene woorden blijven klein, ook als ze in de context naar
  Jezus verwijzen: `een zoon baren`, `de goede herder`, `een koning`.
  Voornaamwoorden volgen wél altijd de hoofdletterregel — `een zoon baren, en
  men zal Hem Immanuël noemen`.
- `hij`/`hem`/`zijn` voor **andere personen** — ook in een zin die over Jezus
  of God gaat. Denk aan Paulus, Petrus, Pilatus, Mozes, Jozef, Johannes.
- **personages in gelijkenissen** (de vader, de koning, de herder, de
  bruidegom), ook al staan ze symbolisch voor God.

Bij de goede herder in Johannes 10:11 krijgen de voornaamwoorden wél een
hoofdletter ("Zijn schapen", "Zijn leven"), omdat Jezus daar over Zichzelf
spreekt. Het woord "herder" zelf blijft klein, net als de andere beelden die
Jezus voor Zichzelf gebruikt (de ware wijnstok, de deur, het brood, het licht
van de wereld).

**Wijzigt een tekst in `antwoorden`, dan wijzigt dezelfde tekst in `correct`
mee.** Controleer na afloop dat elk `correct`-antwoord nog letterlijk in zijn
`antwoorden`-lijst staat.

#### Ook de eerste persoon en de aanspreekvorm

De regel geldt niet alleen voor verwijzingen ín de derde persoon. Hij geldt ook:

- **als God, Jezus of de Geest zélf spreekt** — `ik`, `mij`, `me`, `mijn`,
  `m'n`, `mijzelf`, `mezelf` worden `Ik`, `Mij`, `Me`, `Mijn`, `M'n`,
  `Mijzelf`, `Mezelf`. Bijvoorbeeld: `Kom, volg Mij`, `Dit is Mijn lichaam`,
  `Weid Mijn schapen`, `Mijn trouwe getuige`.
- **als iemand God of Jezus aanspreekt** — `u`, `uw`, `jij`, `je`, `jou`,
  `jouw` worden `U`, `Uw`, `Jij`, `Je`, `Jou`, `Jouw`.

**Ook in letterlijke citaten**, ook waar de bijbelvertaling zelf een kleine
letter gebruikt. De spelling van het spel gaat hier voor die van de vertaling.

**Wat er níet onder valt:**

- **woorden van andere sprekers**: Paulus (`in mijn lichaam`), Petrus, Maria,
  profeten die over zichzelf spreken, mensen die bidden (`help mij`,
  `Heer, ik ben niet waardig`).
- **aanspreekvormen tegen een engel** blijven klein, óók als die engel namens
  God spreekt. Zo blijft in Maria's antwoord aan Gabriël `Laat er met mij
  gebeuren wat u gezegd hebt` allebei klein.
- **personages in gelijkenissen die zelf spreken** (de vader, de koning).
- `je`, `jij`, `jou` die **het kind of de lezer** aanspreken. Dit is veruit de
  grootste groep valse treffers — van de bijna duizend kandidaten in ronde 2
  viel het overgrote deel hierin. Let er extra op.
- `uw` in een gebod dat de **hoorder** aanspreekt: `Heb de Heer uw God lief`,
  `Eer uw vader en moeder`.

De hoofdletter bij God, Jezus en de Heilige Geest geldt ook in foute
antwoorden, en wordt nooit als weggever gezien: zo schrijven we God altijd. Een
hoofdletter die alleen in het goede antwoord of alleen in een afleider staat, is
dus geen reden om een vraag aan te passen. Controleer bij nieuwe vragen alleen
of verwijzingen naar God, Jezus of de Geest overal een hoofdletter hebben, ook
in de afleiders.

#### Namen die bij het nalopen als goddelijke naam tellen

Een controle op deze regel zoekt eerst naar blokken waarin God of Jezus wordt
genoemd. Gebruik deze lijst; hij is bewust ruim:

> God, Gods, Jezus, Christus, Heer, Heere, Heilige Geest, Geest, Messias,
> **Immanuël**, Vader, Zoon, Lam, Verlosser, Redder, Heiland, Zaligmaker,
> Schepper, Gezalfde, Alfa, Omega

`Immanuël` stond er eerst niet bij. Daardoor bleef de vraag bij Matteüs 1:23
bij een eerdere controle buiten beeld: dat blok noemt Jezus nergens anders.

### Hoofdletter bij "Bijbel"

"Bijbel" krijgt een hoofdletter als de tekst bedoeld wordt, ook in
samenstellingen en afleidingen: Bijbelquiz, Bijbelspel, Bijbeltekst,
Bijbelplaats, Bijbels. Uitzondering: gaat het om een exemplaar van het
boek, dan klein (een bijbel kopen, pak uw eigen bijbel erbij,
bijbelpapier). Dit is de officiële spelling (Woordenlijst), geen
eerbiedshoofdletter. De veldnaam bijbelplaats in de code wordt nooit
aangepast; de regel geldt alleen voor tekst die de speler of bezoeker leest.

Meervoud of exemplaar van het boek: bijbels (kleine letter), bijv.
'in oudere bijbels'. De naam: de Bijbel.

### Bijbelplaatsen

- Nummering volgens **Nederlandse bijbels** (NBV, NBG, Willibrord). Die wijkt
  op een paar plekken af van de Engelse, bijvoorbeeld 1 Koningen 5:5 (Engels
  4:25), Handelingen 2:10-11 en 2 Korintiërs 13:13 (Engels 13:14). Controleer
  bij twijfel de Nederlandse telling.
- Verzen uit **hetzelfde hoofdstuk**: komma + spatie, hoofdstuk niet herhalen:
  `Romeinen 15:24, 28`
- **Ander hoofdstuk uit hetzelfde boek**: puntkomma, boeknaam één keer:
  `Marcus 9:2; 14:33`
- **Ander bijbelboek of bron buiten de Bijbel**: ` · ` met volledige boeknaam:
  `1 Timoteüs 1:2 · Titus 1:4`
- Een bereik van verzen of hoofdstukken schrijf je met een gewoon streepje (-),
  niet met een lang streepje (–). Dat geldt zowel in bijbelplaatsen als in
  uitlegteksten. Voorbeelden: Galaten 2:11-13, Handelingen 13-14.
- Jaartallen en tijden houden het lange streepje met spaties: 41 – 44 n.Chr.,
  18.00 – 21.00 uur.
- **Geen toelichting tussen haakjes**; wat het verhaal is, staat in de vraag of
  de uitleg.
- Vragen over de Bijbel als geheel: `algemeen`.
- Staat het antwoord **niet in het vers uit het eigen boek** maar elders in de
  Bijbel, dan komt die tweede plaats erbij na ` · `.
- **Uitzondering:** de bijbelplaatsen in `avatarInfo` volgen
  `kladblok/KLADBLOK-avatarbeschrijvingen.md` en worden daar gewijzigd.

## Plaatsingsregel — gewone pool of Verborgen Schat

Waar materiaal terechtkomt hangt af van hoe vast de herkomst ervan ligt.

**Vaststaande basis → de gewone vraagpools.** De bijbeltekst zelf,
identificeerbare vroegkerkelijke bronnen, gevestigde exegese.

**Herkomst ligt niet vast → de Verborgen Schat.** Overleveringen, dingen die je
alleen buiten de Bijbel vindt. Daar rechtvaardigt "verborgen" het opzoeken.

Voorbeeld, uit `kladblok/KLADBLOK-avatarbeschrijvingen.md`: bij Maria staat
bewust "ze woonde in Nazaret" en niet "uit Nazaret". Lucas 1 zegt alleen dat de
engel daarheen werd gestuurd; over haar afkomst staat er niets. Dat ze opgroeide
in de tempel in Jeruzalem komt uit het Protevangelium van Jakobus en blijft
daarom uit de gewone tekst.

**In Ontdekken mag overlevering wél, mits benoemd.** In Ontdekken mag
overlevering naast wat de Bijbel zelf vertelt, mits de tekst duidelijk zegt dat
het overlevering is ("volgens de overlevering", "in de westerse overlevering",
"oude verhalen"). De Bijbel en de overlevering lopen in één lemma nooit
ongemerkt door elkaar.

## Controleren

**Node.js v24 LTS staat op dit systeem.** Draai na elke wijziging in
`script.js`:

```
node --check script.js
```

Daarnaast:

```
python controleer-consistentie.py
```

Dat script leest `script.js` met een eigen JS-parser, is read-only en geeft
exitcode 1 zodra er een probleem is.

Na inhoudelijke wijzigingen aan vragen ook `python maak-vragen-export.py`
draaien. `vragen-export.md` is automatisch gegenereerd, staat in `.gitignore` en
wordt nooit met de hand bewerkt — corrigeer altijd in `script.js`.

### Rapport naar klembord en Kladblok

Zet aan het eind van elke opdracht het volledige rapport (uitgevoerd,
afwijkingen, gevraagde meldingen, opgevallen, commit-hash) in
`tmp/rapport.md` en overschrijf het vorige. Zet het daarna op het klembord
met:

```
powershell -NoProfile -Command "Get-Content -Raw -Encoding UTF8 tmp/rapport.md | Set-Clipboard"
```

en open het in Kladblok (`start notepad tmp/rapport.md`). Meld in één zin
dat het rapport op het klembord staat. `tmp/` wordt niet gecommit.
