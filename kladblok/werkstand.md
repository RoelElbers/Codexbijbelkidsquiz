# Werkstand — zaterdag 5 december 2026

## Waar we mee bezig zijn
Taalcontrole van alle vragenpools, boek voor boek, in deze werkwijze:
- Begin: git status, git log --oneline -10, controleer-consistentie.py,
  dan maak-vragen-export.py. Roel sleept vragen-export.md in de chat
  (niet plakken uit de terminal: lange uitvoer klapt in en valt weg).
- Claude zet per niveau elke vraag woordelijk neer met alle opties, de
  vondsten met Nu/Voorstel, Roel geeft V/X, Claude maakt één blok voor
  Claude Code per niveau. Codes per vraag: boek + niveau + nummer
  (HdB4, RmZ15, RmG12 enz.).
- Grote goudpools (meer dan ~20 vragen) in twee delen.

## Klaar
Matteüs, Marcus, Lucas, Johannes, Handelingen en Romeinen.
Commits van vandaag:
- 86b13da Handelingen brons
- 39edb9f Handelingen zilver
- 3f63d51 Handelingen goud deel 1
- (hash zie git log) Handelingen goud deel 2
- fab09e2 Romeinen brons
- 2fbe7c1 Romeinen zilver; "volgens" in Matteüs brons 18 en
  Johannes goud 20; RmB24 in de kisten
- 6ab797b Romeinen goud (met RmG1-uitleg en RmG12-antwoord); RmZ15 in
  de kisten

## Besloten vandaag
- "Volgens Paulus", "volgens hem" en "volgens [schrijver]" in vraagzinnen
  worden per boek in de taalcontrole weggewerkt (telling 5 dec: nog ~99
  in de brieven, plus 15× "volgens Hebreeën"; "volgens God" bij Jakobus
  goud). "Volgens die regel" e.d. mag blijven.
- Een afleider mag ook niet kloppen voor iets wat Paulus in een andere
  brief of een hoofdstuk verderop zegt (toegepast bij HdB17, RmB23,
  RmZ2, RmZ9).
- Bij wonderen doet God het wonder, ook in de vraagzin (HdB11, HdG2,
  HdG8, HdZ27).
- Ontdekken houdt "zeven helpers" (Proselieten, Evangelist).
- HdZ24 "ook niet mag eten" en de Tessalonicenzen-vraag "Die zal ook
  niet eten" blijven allebei zo.
- Vragen die nu zelf hun boek noemen, mogen in de kisten (kist: false
  weg bij RmB24 en RmZ15).

## Nog niet verwerkt
- RmG7 (Febe) heeft nog kist: false; voorstel om dat te laten vervallen,
  wacht op Roel.
- In de volgende export nakijken of RmG14 "en die ging ver" heeft
  (plaktekst was ingeklapt).
- controleer-consistentie.py zag "…maar juist wat?" (RmG16) niet als
  vraag die op een kaal vraagwoord eindigt, omdat er een komma voor
  stond. Mogelijk het script aanscherpen; nog niet besproken.
- Optioneel: uitvoer van controleer-consistentie.py in UTF-8 (nu
  verschijnen accenten als �); nog niet besloten.

## Volgende stap
Taalcontrole 1 & 2 Korintiërs: verse export maken en in de chat slepen,
beginnen met brons. Let daarbij ook op de "volgens"-vraagzinnen.
Claude Code had een update klaarstaan: eerst even opnieuw starten.
