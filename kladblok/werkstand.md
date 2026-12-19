# Werkstand — 19 december 2026

## Waar we staan
De controle van alle teksten (december 2026) is afgerond. Nagelopen en verwerkt:
- alle vragen (986 in 18 boeken)
- de Verborgen Schat (19) en de Metgezellen (nu 13, nog niet aan de UI gekoppeld)
- Ontdekken: woordenboek, Wie is wie, Hoe ging dat en de artikelen
- de kerkpagina's, de schermteksten (lang/nl.js), de kaarten
- de pagina's voor volwassenen: voor-ouders, steunen, voor-redacties, contact,
  auteursrecht, privacyverklaring, bedankt, bedankt-donatie
- de metadata (meta description, og-tags, manifest) en de alt-teksten

Stand: laatste commit b7e7951. Cache-buster 601, pagina.css ?v=10, 1018 vragen in de
export. Voorstelnummers lopen tot 472. Bij een nieuwe ronde verder vanaf 473.

## Besloten in deze controle (blijft gelden)
- Overal "adelaar", niet "arend".
- "de Katholieke Kerk" met hoofdletters in lopende tekst over de Kerk als instelling.
  Klein in navigatie, koppen en paginatitels. Poortknop: "Ik ben protestant of evangelisch".
- Bijbelplaats "algemeen" wordt niet getoond. Bij de Verborgen Schat staat het label "Bron:".
- Eindscherm: 8–9 goed → "Bijna gelukt!", 7 of minder → "Goed geprobeerd!".
- Geen toezeggingen over wat er nog komt (animaties, muziek, nieuwe beloningen):
  weggehaald van steunen.html, uit het steunscherm in het spel en uit bedankt.html.
  Later eventueel een lijst van wat al ín de game staat.
- De privacyverklaring is bijgewerkt (19 december) en klopt met wat de game bewaart.
  Bewust niet opgenomen: de extra velden van het contactformulier en de Mollie-knop
  als tweede uitgang.
- Geen "volgens Paulus/Petrus/hem/de brief" in vraagzinnen. Is het nodig, dan de
  schrijver bij naam noemen.
- "de gelovigen" in plaats van "gemeente" waar het niet letterlijk in de Bijbel staat.
- Weggevers tussen vragen controleren over alle boeken en niveaus heen, want in de kist
  wordt alles door elkaar gehusseld.
- Bij gevoelige onderwerpen dicht bij de bijbeltekst blijven. Moeilijke thema's niet
  wegpraten.

## Nog niet verwerkt
- Hebreeën brons 10: de afleider "Door een grote knal" is geparkeerd voor een apart
  gesprek (script.js, rond regel 5427).
- Zodra het album aangaat (PLAKBOEK_ACTIEF = true): de privacyverklaring één regel
  aanvullen (sterren en plaatjes worden dan op het apparaat bewaard), met een nieuwe
  datum "Laatst bijgewerkt".
- index.html, regel 666: verouderd commentaar ("worden de schildpunten gewist").
  Onzichtbaar voor spelers en kan bij een volgende klus mee.
- Idee: zes Verborgen Schat-artikelen hebben nog geen vraag (Apocalyps, Alfa en Omega,
  Lam, Hoe eindigt, Boom des levens, Zeven gemeenten).

## Volgende stap
Geen lopende klus. Een nieuwe werkdag begint in een nieuw gesprek vanuit dit bestand,
plus git status en git log.
