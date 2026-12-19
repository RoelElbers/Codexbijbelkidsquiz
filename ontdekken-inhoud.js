// © 2026 Bijbelkids Quiz (bijbelkidsquiz.nl). Vrij te gebruiken voor les, catechese en Bijbelgroep; zie auteursrecht.html. Alle overige rechten voorbehouden.

/* ============================================================================
   ontdekken-inhoud.js — de teksten van de Ontdekken-hub
   ----------------------------------------------------------------------------
   Alleen inhoud, geen logica. De rubriekenstructuur staat in script.js
   (ontdekRubrieken); dit bestand levert de blokken waar die naar verwijst.
   Wordt vóór script.js ingeladen en draagt hetzelfde cache-busternummer als
   style.css, lang/nl.js en script.js.

   Twee vormen:

     lexicon   een lijst regels, elk in een van twee vormen:
                 { term, uitleg[, bijbelplaats] }   een gewone regel
                 { term, verwijstNaar }             toont de regel met dezelfde
                                                    term uit het lexicon-
                                                    onderwerp met dat id
               Zo staat een tekst maar op één plek en verschijnt hij toch in
               twee lijsten. bijbelplaats is optioneel.
               Elk woord dat ergens achter "Zie ook:" staat, moet in het
               woordenboek te vinden zijn: als eigen term of als verwijzing
               (verwijstNaar). Zo is het woordenboek de plek waar alles op te
               zoeken is.

     artikel   een lijst getypeerde blokken; elk blok rendert op een bestaande
               CSS-klasse, dus er is geen nieuwe opmaak nodig:
                 { kader: "…" }   .naslag-kadertje
                 { kop:   "…" }   h3.naslag-kop
                 { item:  "…" }   p.naslag-item   (mag inline HTML bevatten)
                 { noot:  "…" }   p.naslag-noot
                 { tabel: { koppen: […], rijen: [[…]] } }   table.naslag-tabel
   ========================================================================== */

/* eslint-disable no-unused-vars */

// --- Woorden: het woordenboek (106 termen, waarvan 25 verwijzingen, alfabetisch) ----------------------
const ONTDEK_WOORDENBOEK = [
    { term: "Aanliggen", uitleg: "Zo at men bij een feestmaal: half liggend op een bank of kussens rond een lage tafel, steunend op de linkerelleboog, met de voeten naar buiten, zoals overal in de Grieks-Romeinse wereld gebruikelijk was. Zo kon Johannes bij het Laatste Avondmaal tegen Jezus aan leunen (Johannes 13:23), en kon Maria in Betanië Jezus' voeten zalven (Johannes 12:3).", bijbelplaats: "Johannes 12:2-3; 13:23" },
    { term: "Aanneming (adoptie)", uitleg: "Aanneming is een ouder woord voor adoptie: iemand als je eigen kind aannemen. In het Romeinse Rijk was adoptie een echte, wettelijke handeling, en die ging ver. De aangenomen zoon kreeg de naam van zijn nieuwe vader en werd erfgenaam naast de eigen zonen: in de wet was er geen verschil meer tussen hem en een zoon die in het gezin geboren was. Paulus trekt zelf die lijn: wie kind van God is, is ook erfgenaam. Zo vast ligt de band tussen God en wie Hij als kind heeft aangenomen.", bijbelplaats: "Romeinen 8:15-17" },
    { term: "Allerheiligste", uitleg: "Het meest heilige, afgesloten deel van de tempel, en eerder van de heilige tent in de woestijn. Daar was God op een bijzondere manier aanwezig bij Zijn volk. Alleen de hogepriester mocht er binnen, één keer per jaar, op de Grote Verzoendag. <em>Zie ook: Grote Verzoendag.</em>", bijbelplaats: "Exodus 26:33 · Hebreeën 9:7" },
    { term: "Altaar", uitleg: "Een verhoogde plek, vaak van steen, waar offers aan God werden gebracht. Al Noach bouwde na de zondvloed een altaar, en Abraham bouwde er op veel plaatsen een. In veel kerken staat nu een altaar of een tafel voor het brood en de wijn, van steen of van hout. <em>Zie ook: Offer.</em>", bijbelplaats: "Genesis 8:20; 12:7-8" },
    { term: "Amen", uitleg: "Amen komt van een Hebreeuws woord dat \"vast\" en \"betrouwbaar\" betekent. Wie amen zegt, zegt: zo is het, dit is waar. Na een gebed betekent het ook: zo zij het, laat het zo gebeuren.", bijbelplaats: "Romeinen 1:25" },
    { term: "Apostel", verwijstNaar: "wie-gemeenten" },
    { term: "Aramees", uitleg: "De taal die de meeste mensen in Israël in de tijd van Jezus thuis en op straat spraken. Het lijkt op Hebreeuws zoals Nederlands op Duits lijkt. Het Armeens van Armenië is een heel andere taal: Aramees is genoemd naar Aram, een streek in het huidige Syrië. In de tijd van Jezus sprak men het ook daar, en in het gebied dat nu Irak heet. Jezus sprak het ook: een paar van Zijn Aramese woorden staan nog in de evangeliën, zoals Talita koemi (\"meisje, sta op\", Marcus 5:41), Effata (\"ga open\", Marcus 7:34) en Abba (\"vader\", Marcus 14:36). Daarnaast spraken veel mensen Grieks, de grote taal van het oostelijke deel van het Romeinse Rijk. In die taal is het Nieuwe Testament geschreven. Er zijn nog steeds christenen uit Syrië, Irak en Turkije die een vorm van Aramees spreken. Veel van hen wonen nu in andere landen, ook in Nederland.", bijbelplaats: "Marcus 5:41; 7:34; 14:36" },
    { term: "Avondmaal en eucharistie", uitleg: "Op de avond voor Zijn dood, in de dagen van het Joodse Pesach, at Jezus met Zijn leerlingen het Laatste Avondmaal. Hij nam brood, dankte God, brak het en gaf het aan hen. Daarna gaf Hij hun de beker met wijn. En Hij zei: \"Doe dit om Mij te gedenken.\" Sindsdien vieren christenen dit samen. Bij de eerste christenen lees je in Handelingen over \"het breken van het brood\", en Paulus noemt het \"de maaltijd van de Heer\". Katholieken en orthodoxen noemen het de eucharistie, van een Grieks woord voor \"dankzegging\". Protestanten spreken meestal van het Heilig Avondmaal. In evangelische gemeenten en pinkstergemeenten hoor je ook vaak \"het breken van het brood\". Kerken denken verschillend over wat er bij die viering gebeurt, maar bijna alle kerken vieren het, omdat Jezus het zelf vroeg. <em>Zie ook: Didache, Pasen, Verbond.</em>", bijbelplaats: "Lucas 22:19-20 · Handelingen 2:42 · 1 Korintiërs 11:20, 23-26" },
    { term: "Barmhartigheid", uitleg: "Medelijden dat in actie komt: je ziet dat iemand het moeilijk heeft, en je doet er iets aan. Het bekendste voorbeeld is de barmhartige Samaritaan. Hij stopte bij een gewonde man die anderen hadden laten liggen, en zorgde voor hem. In de Bijbel is God zelf barmhartig, en Jezus zegt: \"Wees barmhartig, zoals jullie Vader barmhartig is.\" <em>Zie ook: Genade.</em>", bijbelplaats: "Lucas 6:36; 10:30-37" },
    { term: "Bekering", uitleg: "Je leven omdraaien: je afkeren van wat verkeerd is en je naar God toekeren. Je kunt het zien als een ommekeer van 180 graden — je loopt als het ware de andere kant op. In de Bijbel hoort daar vaak spijt bij over wat je fout deed, en het verlangen om opnieuw te beginnen.", bijbelplaats: "Marcus 1:15" },
    { term: "Besnijdenis", uitleg: "Het teken van het verbond dat God met Abraham sloot (Genesis 17). Joodse jongens krijgen het op de achtste dag na hun geboorte; ook Jezus werd besneden (Lucas 2:21). In de eerste gemeenten was de grote vraag of niet-Joden die in Jezus gingen geloven, zich ook moesten laten besnijden. De apostelen kwamen daarvoor in Jeruzalem bij elkaar en besloten dat het niet nodig was (Handelingen 15). Paulus schrijft erover in zijn brief aan de Galaten. <em>Zie ook: Kinderen van Abraham, Verbond.</em>", bijbelplaats: "Genesis 17:10-12 · Lucas 2:21 · Handelingen 15 · Galaten 5:6" },
    { term: "Bezonnenheid", uitleg: "Rustig en verstandig nadenken voordat je iets zegt of doet, en je niet laten meeslepen door angst of boosheid. Paulus schrijft aan Timoteüs dat God ons een geest van kracht, liefde en bezonnenheid heeft gegeven.", bijbelplaats: "2 Timoteüs 1:7" },
    { term: "Bisschop", uitleg: "Een leider in de kerk. Het woord komt via het Latijn van het Griekse <em>episkopos</em>: iemand die toezicht houdt. In de Katholieke Kerk leidt een bisschop een bisdom, een gebied met veel parochies, zoals een herder die voor een grote kudde zorgt. Katholieken zien de bisschoppen als opvolgers van de apostelen. De bisschop van Rome is de paus. Een bisschop draagt bij plechtige vieringen een mijter (een hoge, puntige muts) en een staf die op een herdersstaf lijkt. Sint-Nicolaas was ook bisschop, in de stad Myra in het huidige Turkije. Daarom heeft Sinterklaas een mijter en een staf. Ook de orthodoxe kerken en sommige protestantse kerken kennen bisschoppen. <em>Zie ook: Apostel, Opziener.</em>", bijbelplaats: "1 Timoteüs 3:1-2" },
    { term: "Boek van het leven", uitleg: "Een beeld voor Gods lijst van iedereen die bij Hem hoort. Al Mozes spreekt over een boek dat God bijhoudt. Jezus zegt tegen Zijn leerlingen dat ze blij mogen zijn dat hun namen in de hemel zijn opgeschreven. Paulus en het boek Openbaring noemen het het boek van het leven.", bijbelplaats: "Exodus 32:32 · Lucas 10:20 · Filippenzen 4:3 · Openbaring 3:5" },
    { term: "Cohort (afdeling)", verwijstNaar: "wie-leger" },
    { term: "Dekapolis", uitleg: "Grieks voor \"tien steden\": een groep Grieks-Romeinse steden, vooral ten oosten van het meer van Galilea en de Jordaan.\n\nGriekse steden, zo ver van Griekenland? Dat komt door Alexander de Grote. Rond 332&nbsp;v.Chr. veroverde hij het hele gebied. Na zijn dood kwamen Griekse soldaten, handelaars en bestuurders hier wonen. Zij bouwden steden zoals in Griekenland, met theaters, tempels voor Griekse goden, badhuizen en sportvelden, en ze spraken Grieks.\n\nLater veroverden Joodse koningen een deel van deze steden. Toen de Romeinse veldheer Pompeius het land in 63&nbsp;v.Chr. innam, kregen de steden hun eigen bestuur terug. Ze werden samen de Dekapolis genoemd, maar vormden geen land met vaste grenzen. Zelfs welke steden er precies bij hoorden, verschilt per oude schrijver.\n\nBekende steden zijn Gerasa (nu Jerash in Jordanië, met grote ruïnes), Philadelphia (nu Amman) en Scythopolis, de enige aan de westkant van de Jordaan.\n\nVoor Joden voelde de Dekapolis als buitenland. Juist daarom is het bijzonder dat Jezus er kwam: de man die Hij er genas, vertelde daarna in de tien steden over Hem.", bijbelplaats: "Marcus 5:1-20; 7:31 · Matteüs 4:25" },
    { term: "Denarie", uitleg: "Een Romeins zilveren muntje van zo'n vier gram, met het hoofd van de keizer erop. Het was het loon voor één hele dag werken, van zonsopgang tot zonsondergang. In euro's kun je het op twee manieren bekijken. Kijk je naar wat iemand nu op een hele werkdag verdient, dan is het zo'n €&nbsp;150 à 200. Kijk je alleen naar het zilver waar het muntje van gemaakt is, dan is het maar ongeveer €&nbsp;6 waard. In de gelijkenis van de arbeiders krijgt iedereen er één voor een dag werken (Matteüs 20:2). Jezus vroeg om zo'n munt toen Hem gevraagd werd of je belasting moest betalen (Matteüs 22:19). <em>Zie ook: Geld.</em>", bijbelplaats: "Matteüs 20:2; 22:19" },
    { term: "Diaken", verwijstNaar: "wie-gemeenten" },
    { term: "Didache", uitleg: "Een van de oudste christelijke geschriften buiten de Bijbel, van rond het jaar 100. <em>Didache</em> is Grieks voor \"onderwijs\"; het boekje heet voluit \"Het onderwijs van de twaalf apostelen\". Het laat zien hoe de eerste christenen leefden: hoe ze doopten, samen de maaltijd van de Heer vierden en baden. Ze baden bijvoorbeeld drie keer per dag het Onzevader. De Didache staat niet in de Bijbel, maar is een van de belangrijkste geschriften van de vroege kerk. <em>Zie ook: Maranata.</em>" },
    { term: "Discipel (leerling)", verwijstNaar: "wie-gemeenten" },
    { term: "Doop", uitleg: "Iemand wordt met water gedoopt in de naam van de Vader, de Zoon en de Heilige Geest. De doop verbindt iemand met Jezus en met de kerk. Het Griekse woord <em>baptizein</em> betekent \"onderdompelen\" of \"wassen\". Al vóór Jezus doopte Johannes de Doper mensen in de Jordaan, als teken dat ze hun leven wilden omkeren, en ook Jezus liet Zich door hem dopen. Na Zijn opstanding gaf Jezus Zijn leerlingen de opdracht om mensen uit alle volken te dopen. In de Bijbel lieten sommige mensen zich samen met hun hele huis dopen, zoals Lydia en de gevangenbewaarder in Filippi. Of daar ook kleine kinderen bij waren, vertelt de Bijbel niet. Maar al heel vroeg in de kerk werden ook kinderen gedoopt, en zo gebeurt het nog steeds in de meeste kerken: daar worden ook baby's gedoopt, en is de doop het begin van een leven als christen. In andere kerken word je gedoopt als je zelf kunt zeggen dat je in Jezus gelooft, zoals in de Bijbel veel mensen gedoopt werden nadat ze tot geloof waren gekomen. Soms wordt er water over het hoofd gegoten, soms ga je helemaal kopje-onder. <em>Zie ook: Bekering, Wedergeboorte.</em>", bijbelplaats: "Matteüs 3:13-17; 28:19 · Handelingen 2:41; 16:15, 33" },
    { term: "Eed", uitleg: "Een plechtige belofte waarbij je God als getuige noemt, zodat iedereen weet dat je het meent. In de tijd van Jezus hadden sommige leiders regels bedacht over welke eed wel telde en welke niet. Jezus zegt dat het daar niet om gaat: wie de waarheid spreekt, heeft geen trucjes nodig. \"Laat jullie ja ja zijn, en jullie nee nee.\" Daarom leggen sommige christenen, zoals de doopsgezinden, liever geen eed af. In Nederland mag je in de rechtszaal kiezen: een eed of een belofte.", bijbelplaats: "Matteüs 5:33-37; 23:16-22" },
    { term: "Eeuwig leven", uitleg: "Leven met God dat nooit ophoudt. Jezus zegt dat het al nu begint: eeuwig leven is God leren kennen, en Jezus, die door God gezonden is. En het gaat door, ook na de dood.", bijbelplaats: "Johannes 17:3" },
    { term: "Etnarch", verwijstNaar: "wie-bestuur" },
    { term: "Evangelie", uitleg: "Het woord komt van het Griekse <em>euangelion</em> en betekent \"goed nieuws\". Paulus kende het al uit de profeet Jesaja, die schrijft over een bode met goed nieuws van vrede en redding. Het zijn ook de vier boeken die het leven van Jezus vertellen: Matteüs, Marcus, Lucas en Johannes. Al vroeg in de kerk kreeg elke schrijver een eigen symbool, naar de vier wezens rond Gods troon in Openbaring: de mens, de leeuw, de stier en de adelaar. Het zijn precies de tekens die je in dit spel als trofee kunt verdienen.", bijbelplaats: "Jesaja 52:7 · Romeinen 10:15 · Openbaring 4:7" },
    { term: "Evangelist", verwijstNaar: "wie-gemeenten" },
    { term: "Farizeeën", verwijstNaar: "wie-groepen" },
    { term: "Gave (gaven van de Geest)", uitleg: "Een gave is iets goeds dat je van God krijgt om er anderen mee te helpen. Paulus schrijft aan de gemeente in Korinte dat er veel verschillende gaven zijn, maar dat ze allemaal van dezelfde Geest komen. Hij noemt onder andere wijsheid, kennis, geloof, de gave om zieken te genezen, profeteren en het spreken in andere talen. Niemand heeft ze allemaal, en iedere gelovige krijgt er een. Dat hoeft niets bijzonders te zijn: Paulus noemt ook helpen, bemoedigen en leiding geven gaven van de Geest. Die gave is bedoeld om er de hele gemeente mee te helpen, zoals elk deel van het lichaam nodig is. Meteen daarna schrijft Paulus zijn beroemde stuk over de liefde: zonder liefde zijn alle gaven niets waard.\n\nIn de katholieke kerk spreekt men ook over de zeven gaven van de Heilige Geest. Die komen uit het boek Jesaja. In de Hebreeuwse tekst noemt Jesaja er zes: wijsheid, verstand, raad, sterkte, kennis en ontzag voor God. Het ontzag voor God noemt hij twee keer achter elkaar. In de oude Griekse vertaling werd de eerste keer vertaald met vroomheid, en zo werden het er zeven. Wie het nazoekt in een Nederlandse bijbel, telt er daarom meestal zes. Bij het vormsel bidt de bisschop dat de vormelingen die gaven ontvangen. In pinkstergemeenten en veel evangelische gemeenten krijgen juist de gaven uit de brief aan de Korintiërs veel aandacht. <em>Zie ook: Heilige Geest, Profeet, Vrucht van de Geest.</em>", bijbelplaats: "1 Korintiërs 12:4-11, 27-30; 13:1-2 · Romeinen 12:6-8 · Jesaja 11:2-3" },
    { term: "Gebed (bidden)", uitleg: "Praten met God: Hem danken, Hem eren, Hem iets vragen of iets aan Hem vertellen. Dat kan hardop of in stilte, alleen of samen, met je eigen woorden of met woorden die al heel oud zijn, zoals de Psalmen. Jezus bad zelf ook vaak, soms een hele nacht. Toen Zijn leerlingen vroegen of Hij hun wilde leren bidden, leerde Hij hun het Onzevader. <em>Zie ook: Amen.</em>", bijbelplaats: "Lucas 6:12; 11:1-4" },
    { term: "Gebedsriemen", uitleg: "Twee leren doosjes met kleine rolletjes erin. Op die rolletjes staan teksten uit de Wet, zoals het gebed dat begint met \"Luister, Israël\". Joodse mannen binden de doosjes met leren riempjes om hun arm en op hun voorhoofd als ze 's ochtends bidden. Zo doen ze letterlijk wat in Deuteronomium staat: draag Gods woorden op je arm en op je voorhoofd. Ook nu nog dragen Joodse mannen ze. In het Hebreeuws heten ze tefillin. Jezus verwijt sommige leiders dat ze hun gebedsriemen extra breed maken, zodat iedereen kan zien hoe vroom ze zijn. <em>Zie ook: Kwastjes.</em>", bijbelplaats: "Deuteronomium 6:4-8 · Matteüs 23:5" },
    { term: "Gelijkenis", uitleg: "Een kort verhaal dat Jezus vertelde om iets groots uit te leggen met iets gewoons. Door over schapen, zaadjes of een verloren muntje te vertellen, maakte Hij een diepe les ineens begrijpelijk. Het bekendste voorbeeld is misschien wel het verhaal van de verloren zoon.", bijbelplaats: "Matteüs 13:3-9, 31-32 · Lucas 15" },
    { term: "Geloof", uitleg: "Geloof is meer dan iets voor waar houden: het is vertrouwen op God, zoals een kind op zijn vader vertrouwt. Hebreeën noemt het zeker zijn van wat je hoopt en niet ziet. Paulus schrijft dat je niet door je eigen daden gered wordt, maar door het geloof, als een geschenk van God. Jakobus voegt eraan toe dat echt geloof te zien is in wat je doet; geloof zonder daden noemt hij dood. Ze bedoelen hetzelfde: geloof dat werkt door de liefde. <em>Zie ook: Genade, Gerechtigheid.</em>", bijbelplaats: "Hebreeën 11:1 · Efeziërs 2:8-9 · Jakobus 2:17 · Galaten 5:6" },
    { term: "Gemeente", uitleg: "In de Bijbel is een gemeente de groep christenen in één plaats, bijvoorbeeld \"de gemeente van God in Korinte\". Kerkgebouwen waren er toen nog niet: de gelovigen kwamen vaak bij iemand thuis bij elkaar. Vandaag gebruiken christenen allebei de woorden. De grote gemeenschappen heten meestal een kerk, zoals de Katholieke Kerk, de Protestantse Kerk of de Orthodoxe Kerk. Een plaatselijke groep heet vaak een gemeente; katholieken spreken van een parochie. Sommige groepen noemen zich alleen gemeente, zoals evangelische gemeenten, baptistengemeenten en pinkstergemeenten. Allebei is goed. Het gaat namelijk niet om het gebouw of om de naam, maar om de mensen die samen bij Jezus horen. En dat zijn ze allemaal. <em>Zie ook: Kerk.</em>", bijbelplaats: "1 Korintiërs 1:2 · Romeinen 16:5" },
    { term: "Genade", uitleg: "Iets goeds krijgen wat je niet verdiend hebt; onverdiende vriendelijkheid. Het is een cadeau, geen beloning — je hoeft er niets voor te presteren. In de Bijbel gaat het vaak over Gods genade: dat Hij goed is voor mensen, ook als ze het niet \"verdiend\" hebben. Wie dat cadeau ontvangt, mag er in dankbaarheid naar leven. <em>Zie ook: Geloof.</em>", bijbelplaats: "Efeziërs 2:8-9" },
    { term: "Gerechtigheid", uitleg: "Goed en recht zijn in de ogen van God. Het gaat over eerlijk en goed omgaan met andere mensen, maar ook over de verhouding tussen mensen en God. Paulus schrijft dat God mensen rechtvaardig maakt, als een geschenk, door het geloof in Jezus Christus. <em>Zie ook: Geloof.</em>", bijbelplaats: "Matteüs 5:6 · Romeinen 3:22-24" },
    { term: "Godvrezenden", verwijstNaar: "wie-groepen" },
    { term: "Grote Verzoendag", uitleg: "De belangrijkste Joodse vastendag van het jaar, in het Hebreeuws Jom Kipoer. Alleen op die dag ging de hogepriester het allerheiligste binnen, om daar te offeren voor zijn eigen zonden en die van het volk. Daarna werd een bok levend de woestijn in gestuurd, symbolisch beladen met de zonden van het volk; daar komt ons woord \"zondebok\" vandaan. Joden vieren Jom Kipoer nog altijd. Hebreeën vergelijkt deze dag met Jezus, die Zijn offer eens en voorgoed heeft gebracht. <em>Zie ook: Offer.</em>", bijbelplaats: "Leviticus 16 · Hebreeën 9:7, 11-12" },
    { term: "Heidenen", verwijstNaar: "wie-groepen" },
    { term: "Heilig (heiligen)", uitleg: "Heilig betekent in de Bijbel in de eerste plaats: apart gezet voor God. In het Hebreeuws is dat <em>qadosj</em>, in het Grieks <em>hagios</em>. God zelf is heilig: Hij is anders dan alles wat Hij gemaakt heeft. Wat bij Hem hoort, heet daarom ook heilig, zoals de tempel, het altaar en de sabbat.\n\nPaulus noemt alle gelovigen \"heiligen\", ook in een gemeente waar veel misging, zoals in Korinte. Hij bedoelt daarmee niet dat ze nooit iets verkeerds deden, maar dat ze bij God horen. Daarna roept hij hen op om ook zo te leven.\n\nLater kreeg het woord in de kerk een extra betekenis. In de katholieke en de orthodoxe kerk is een heilige iemand van wie de kerk erkent dat hij of zij nu bij God is, en wiens leven met God een voorbeeld en inspiratie is voor anderen. Op hun feestdag wordt aan hen gedacht. Katholieke en orthodoxe gelovigen vragen heiligen ook om voor hen te bidden, zoals je een vriend om gebed vraagt. Ze eren de heiligen, maar aanbidden alleen God. Sint-Maarten en Sint-Nicolaas zijn daar bekende voorbeelden van; het woordje \"sint\" komt van het Latijnse <em>sanctus</em>, \"heilig\". In protestantse kerken gebruikt men het woord vooral zoals Paulus: voor alle gelovigen samen.\n\nIn de Apostolische Geloofsbelijdenis belijden katholieken en veel protestanten samen dezelfde woorden: \"de gemeenschap der heiligen\". Voor beide gaat het om alle gelovigen, die met Christus en met elkaar verbonden zijn. Katholieken denken daarbij ook uitdrukkelijk aan de gelovigen die al bij God zijn, onder wie de heiligen.", bijbelplaats: "Leviticus 19:2 · 1 Korintiërs 1:2" },
    { term: "Heilige Geest", uitleg: "De Heilige Geest is God zelf: de derde persoon van de Drie-eenheid. Christenen geloven in één God in drie personen — de Vader, de Zoon (Jezus) en de Heilige Geest — die samen tóch één God zijn. De Heilige Geest werkt in mensen: Hij geeft moed en troost en helpt hen om dichter bij God te leven. Je kunt Hem niet zien, net zomin als je de wind ziet, maar je merkt wel wat Hij doet. <em>Zie ook: Gave, Onderpand, Vrucht van de Geest.</em>", bijbelplaats: "Matteüs 28:19 · Johannes 3:8 · 2 Korintiërs 13:13" },
    { term: "Hemelvaart", uitleg: "Het moment waarop Jezus, na Zijn opstanding, omhoogging naar de hemel en niet langer op aarde bij Zijn leerlingen bleef. Christenen herdenken dit op Hemelvaartsdag, de veertigste dag vanaf Pasen, als je Paaszondag zelf meetelt. Daarom valt die dag altijd op een donderdag — voor veel kinderen ook gewoon een vrije dag.", bijbelplaats: "Handelingen 1:3-11" },
    { term: "Herder (in de gemeente)", verwijstNaar: "wie-gemeenten" },
    { term: "Hoeksteen", uitleg: "Een heel belangrijke steen op de hoek van een gebouw, waar twee muren bij elkaar komen. Het was de eerste steen van het fundament: alle andere stenen werden ernaar gericht, zodat de muren recht kwamen te staan. Zo'n steen gaf het hele gebouw stevigheid. In een psalm staat dat de steen die de bouwers hadden afgekeurd, de hoeksteen is geworden. Jezus past die woorden toe op Zichzelf. Paulus schrijft dat de gelovigen samen één gebouw vormen, met Christus Jezus als hoeksteen. Petrus noemt de gelovigen levende stenen die samen één huis vormen, met Jezus als hoeksteen.", bijbelplaats: "Psalm 118:22 · Matteüs 21:42 · Efeziërs 2:20 · 1 Petrus 2:4-7" },
    { term: "Hogepriester", verwijstNaar: "wie-tempel" },
    { term: "Honderdman (centurio)", verwijstNaar: "wie-leger" },
    { term: "Ik ben", uitleg: "In het evangelie van Johannes zegt Jezus zeven keer met een beeld wie Hij is:<br>1. Ik ben het brood dat leven geeft<br>2. Ik ben het licht van de wereld<br>3. Ik ben de deur<br>4. Ik ben de goede herder<br>5. Ik ben de opstanding en het leven<br>6. Ik ben de weg, de waarheid en het leven<br>7. Ik ben de ware wijnstok\n\nSoms zegt Hij ook alleen \"Ik ben\", zoals in: \"Voordat Abraham er was, ben Ik\" (Johannes 8:58). Dat doet denken aan de naam waarmee God Zich aan Mozes bekendmaakte: \"Ik ben\" (Exodus 3:14).", bijbelplaats: "Johannes 6:35; 8:12, 58; 10:9, 11; 11:25; 14:6; 15:1 · Exodus 3:14" },
    { term: "Kerk", uitleg: "Het woord kerk betekent twee dingen. Het is het gebouw waar christenen samenkomen. Maar het is vooral de groep mensen zelf: de kerk zijn de christenen, niet de stenen. In het Grieks, de taal waarin het Nieuwe Testament is geschreven, staat er <span class=\"grieks\">ἐκκλησία</span> (<em>ekklesia</em>). Het woord is gevormd uit <em>ek</em> (\"uit\") en <em>kaleō</em> (\"roepen\"), en betekende \"vergadering\". In een Griekse stad was de <em>ekklesia</em> de vergadering van alle burgers, die met een roep bijeen werd geroepen. In de Griekse vertaling van het Oude Testament was het ook het woord voor de samenkomst van Gods volk. Paulus gebruikt datzelfde woord voor de christenen: mensen die door God bij elkaar geroepen zijn. In onze Bijbel wordt <em>ekklesia</em> soms vertaald met \"gemeente\" en soms met \"kerk\" — het is dus hetzelfde woord. Ons woord kerk komt van een ánder Grieks woord: <span class=\"grieks\">κυριακόν</span> (<em>kyriakon</em>). Dat betekent \"wat van de Heer is\", van <em>kyrios</em>, \"Heer\". Toen de christenen na een paar honderd jaar eigen gebouwen kregen om in samen te komen, noemden ze zo'n gebouw het <em>kyriakon</em>: het huis van de Heer. Dat woord reisde mee naar het noorden van Europa en werd daar kerk — en ook het Duitse <em>Kirche</em> en het Engelse <em>church</em>. Grappig genoeg had het Grieks dus twee woorden: <em>ekklesia</em> vooral voor de mensen en <em>kyriakon</em> voor het gebouw. Wij hebben daar één woord van gemaakt. Als je \"kerk\" zegt, kun je dus allebei bedoelen — en meestal bedoelen we de mensen. <em>Zie ook: Gemeente.</em>", bijbelplaats: "Matteüs 16:18" },
    { term: "Kinderen van Abraham", uitleg: "Zo noemde het Joodse volk zichzelf, omdat het van Abraham afstamde. Johannes de Doper waarschuwde dat afstamming alleen niet genoeg is: God kan uit stenen kinderen van Abraham maken (Matteüs 3:9). Jezus noemde de tollenaar Zacheüs een zoon van Abraham, toen die zijn leven veranderde (Lucas 19:9). Paulus schrijft dat iedereen die gelooft zoals Abraham, bij zijn familie hoort, ook wie geen Jood is. God had Abraham namelijk beloofd dat alle volken door hem gezegend zouden worden (Galaten 3:7-8). <em>Zie ook: Besnijdenis, Verbond.</em>", bijbelplaats: "Matteüs 3:9 · Lucas 19:9 · Johannes 8:33, 39 · Galaten 3:7-8" },
    { term: "Kolonie", uitleg: "Een stad buiten Italië die als een stukje Rome werd bestuurd, met Romeinse wetten en een Romeins bestuur. Vaak kregen oud-soldaten van het Romeinse leger er een stuk land, als beloning voor hun dienst. Filippi was zo'n kolonie, en veel inwoners waren Romeins burger. Daarom begrepen de Filippenzen meteen wat Paulus bedoelde toen hij schreef dat het burgerschap van de gelovigen in de hemel is.", bijbelplaats: "Handelingen 16:12, 21 · Filippenzen 3:20" },
    { term: "Koninkrijk van God", uitleg: "Niet een land dat je op de kaart kunt aanwijzen, maar Gods koningschap: daar waar God koning is. Jezus zei dat het Koninkrijk van God dichtbij was gekomen, en Hij leerde Zijn leerlingen in het Onzevader bidden dat Gods koninkrijk zou komen. Het is er dus al, en het moet nog helemaal komen. Soms heet het ook \"het hemelrijk\" of \"het koninkrijk der hemelen\".", bijbelplaats: "Marcus 1:15 · Matteüs 6:10" },
    { term: "Kruisiging", uitleg: "Een wrede Romeinse straf waarbij iemand aan een kruis werd vastgemaakt. Het was ook een straf vol schande: Rome gebruikte die straf voor slaven, misdadigers en opstandelingen. Jezus werd op deze manier ter dood gebracht. Daarom vonden veel mensen het vreemd dat juist een gekruisigde de Messias zou zijn (1 Korintiërs 1:23). Maar voor Paulus was het kruis juist iets om trots op te zijn (Galaten 6:14). Daar gaf Jezus Zichzelf om ons te verlossen uit de macht van het kwaad (Galaten 1:4). <em>Zie ook: Verlossing, Verzoening.</em>", bijbelplaats: "1 Korintiërs 1:23 · Galaten 1:4; 6:14" },
    { term: "Kwastjes (aan de mantel)", uitleg: "Kwastjes aan de vier hoeken van de mantel, met een blauwe draad erin. God gaf de Israëlieten de opdracht ze te dragen als geheugensteun: zie je ze, dan denk je aan Gods geboden. Ook Jezus droeg ze. Een zieke vrouw raakte zo'n kwastje van Zijn mantel aan en werd beter. Ook nu nog dragen Joodse mannen kwastjes, aan een gebedsmantel of onder hun kleren. In het Hebreeuws heten ze tsitsit. <em>Zie ook: Gebedsriemen.</em>", bijbelplaats: "Numeri 15:38-39 · Deuteronomium 22:12 · Matteüs 9:20-22; 14:36" },
    { term: "Lazarus", uitleg: "In het Nieuwe Testament komen twee mannen met de naam Lazarus voor. De ene is een vriend van Jezus, de broer van Marta en Maria uit Betanië. Jezus wekte hem op uit de dood. De andere is een bedelaar in een gelijkenis die Jezus vertelt (Lucas 16:19-31). De naam is een vorm van Eleazar en betekent \"God heeft geholpen\".", bijbelplaats: "Johannes 11:1-44 · Lucas 16:19-31" },
    { term: "Leraar", verwijstNaar: "wie-gemeenten" },
    { term: "Levend water", uitleg: "Stromend water uit een bron of een rivier: fris, schoon en altijd in beweging. Daartegenover stond water dat stilstond, zoals regenwater in een regenbak die in de rots was uitgehakt. Dat werd ook gedronken; in Jeruzalem had bijna elk huis er een. Maar het kon na een tijd muf worden, en een regenbak met een scheur liep leeg. Levend water was het beste water dat er was. In het Hebreeuws heet het majim chajiem. De profeet Jeremia zet de twee tegenover elkaar: God is \"de bron van levend water\", maar het volk hakt zelf regenbakken uit die het water niet eens vasthouden. Jezus belooft de Samaritaanse vrouw levend water. Daarmee bedoelt Hij het leven dat Hij geeft en dat nooit opdroogt: het eeuwige leven. Later zegt Johannes erbij dat Jezus met dat levende water de Geest bedoelde.", bijbelplaats: "Jeremia 2:13 · Johannes 4:10-14; 7:38-39" },
    { term: "Leviet", verwijstNaar: "wie-tempel" },
    { term: "Maranata", uitleg: "Een gebed in het Aramees, de taal die Jezus en Zijn leerlingen thuis spraken. Je kunt het woord op twee manieren opdelen: marana tha, \"Kom, Heer!\", of maran atha, \"Onze Heer komt\". De meeste vertalingen kiezen \"Kom, Heer!\", omdat aan het eind van Openbaring hetzelfde gebed in het Grieks staat: \"Kom, Heer Jezus!\" De eerste christenen baden het al: het staat in een gebed in de Didache, een van de oudste geschriften van de vroege kerk. Paulus schrijft het aan het slot van zijn eerste brief aan de Korintiërs. <em>Zie ook: Didache.</em>", bijbelplaats: "1 Korintiërs 16:22 · Openbaring 22:20" },
    { term: "Martelaar", uitleg: "Iemand die aan zijn geloof vasthoudt, zelfs als hij daarvoor gedood wordt. Het woord komt van het Griekse <em>martys</em>, dat \"getuige\" betekent. Stefanus was de eerste in de vroege kerk.", bijbelplaats: "Handelingen 7:54-60" },
    { term: "Messias", uitleg: "Een Hebreeuws woord dat \"de gezalfde\" betekent: iemand die met olie gezalfd werd als teken dat God hem uitkoos, zoals vroeger bij koningen. De profeten beloven een redder uit het huis van David, en in de tijd van Jezus keken veel Joden naar Hem uit. Christenen geloven dat Jezus die Messias is. In het Grieks heet \"de gezalfde\" trouwens \"Christus\" — dus Messias en Christus betekenen precies hetzelfde, alleen in een andere taal.", bijbelplaats: "Johannes 1:41" },
    { term: "Offer", uitleg: "Iets waardevols dat je aan God geeft. In de tijd van de Bijbel brachten mensen bijvoorbeeld dieren, graan of wijn naar het altaar in de tempel. Er waren verschillende offers: om God te danken, om Hem te eren, en om verzoening te doen voor zonden. Bij offers van dieren speelde het bloed een bijzondere rol. Dat klinkt ons vreemd in de oren, maar in de Bijbel staat het bloed voor het leven: er werd een leven aan God gegeven, zodat de zonden vergeven konden worden. Als het Nieuwe Testament spreekt over \"het bloed van Christus\", bedoelt het daarom: Jezus gaf Zijn leven voor ons. <em>Zie ook: Grote Verzoendag.</em>", bijbelplaats: "Leviticus 1-7; 17:11 · Hebreeën 9:22" },
    { term: "Onderpand", uitleg: "In gewoon Nederlands is een onderpand iets wat je afgeeft als zekerheid en later weer terugkrijgt. Paulus gebruikt een Grieks woord dat iets anders betekent: <em>arrabōn</em>, een eerste betaling, als belofte dat de rest nog komt. Hij schrijft dat God de Geest als onderpand in het hart van de gelovigen heeft gegeven. De Geest is zo een voorproefje van alles wat God nog gaat geven. <em>Zie ook: Heilige Geest, Opstanding.</em>", bijbelplaats: "2 Korintiërs 1:22; 5:5 · Efeziërs 1:14" },
    { term: "Openbaring", uitleg: "Iets wat God laat zien of bekendmaakt dat mensen uit zichzelf niet konden weten. Het Griekse woord is <em>apokalypsis</em>: onthulling, alsof er een doek wordt weggetrokken. Daar komt ons woord \"apocalyps\" vandaan. Het is ook de naam van het laatste boek van de Bijbel.", bijbelplaats: "Openbaring 1:1" },
    { term: "Opstanding", uitleg: "Weer levend worden na de dood. Jezus wekte mensen weer tot leven, zoals Lazarus, maar zij stierven later toch. Jezus' eigen opstanding was anders: Hij stond op de derde dag op tot een nieuw leven waarover de dood geen macht meer heeft. Dat vieren christenen met Pasen. Het is het grote keerpunt waar de evangeliën naartoe werken. Paulus noemt Jezus de eersteling van wie gestorven zijn. Zoals de eerste vruchten laten zien dat de hele oogst eraan komt, zo is Zijn opstanding de belofte dat ook wie bij Hem hoort, eens zal opstaan. <em>Zie ook: Onderpand.</em>", bijbelplaats: "Johannes 11:43-44 · Romeinen 6:9 · 1 Korintiërs 15:20-23" },
    { term: "Opziener", verwijstNaar: "wie-gemeenten" },
    { term: "Oudste (ouderling)", verwijstNaar: "wie-gemeenten" },
    { term: "Pasen (Pesach)", uitleg: "Pesach is het Joodse feest waarop gevierd wordt dat God het volk Israël lang geleden uit de slavernij in Egypte bevrijdde. Joden vieren het nog altijd. Jezus vierde dit feest ook, en in diezelfde dagen stierf Hij en stond Hij op. Daarom vieren christenen met Pasen de opstanding van Jezus. Ons woord Pasen komt zelfs van Pesach. De twee feesten horen bij elkaar, maar hebben elk hun eigen betekenis.", bijbelplaats: "Exodus 12 · Lucas 22:15 · 1 Korintiërs 5:7" },
    { term: "Perkament", uitleg: "Dun bewerkte dierenhuid waarop vroeger werd geschreven. Het was sterker en duurzamer dan papyrus, maar ook duurder; daarom schreef men meestal op papyrus. Het woord komt van de stad Pergamum, waar veel perkament gemaakt werd. Pergamum is ook een van de zeven steden uit Openbaring. In 2 Timoteüs vraagt Paulus of Timoteüs de boekrollen en vooral de perkamenten wil meebrengen.", bijbelplaats: "2 Timoteüs 4:13 · Openbaring 2:12" },
    { term: "Pinksteren (Wekenfeest)", uitleg: "Het Wekenfeest was een Joods oogstfeest, zeven weken na Pesach: men bracht de eerste broden van de nieuwe tarwe naar de tempel. Griekssprekende Joden noemden het <em>pentēkostē</em>, \"de vijftigste\", en daar komt ons woord Pinksteren vandaan. Op dat feest kwam de Heilige Geest op de leerlingen (Handelingen 2:1-4). Daarom vieren christenen met Pinksteren de komst van de Heilige Geest.", bijbelplaats: "Leviticus 23:15-17 · Handelingen 2:1-4" },
    { term: "Priester", verwijstNaar: "wie-tempel" },
    { term: "Profeet (profetes)", verwijstNaar: "wie-gemeenten" },
    { term: "Proselieten", verwijstNaar: "wie-groepen" },
    { term: "Rechtvaardig", uitleg: "Eerlijk en betrouwbaar; iemand die anderen eerlijk behandelt en leeft zoals God het bedoelt. Zo noemt Matteüs Jozef, de man van Maria, een rechtvaardig man. <em>Zie ook: Gerechtigheid.</em>", bijbelplaats: "Matteüs 1:19" },
    { term: "Rein en onrein", uitleg: "In de Wet van Mozes betekende \"onrein\" niet vies of zondig, maar: even niet geschikt om in de tempel bij God te komen. Je kon onrein worden door bijvoorbeeld een dode aan te raken of door een huidziekte. Door je te wassen werd je weer rein. Daarom wasten Joden voor het eten hun handen, en stonden er in huizen stenen vaten met water klaar: steen kon volgens de Joodse regels niet onrein worden. Er waren ook regels over eten: sommige dieren, zoals het varken, waren onrein en mochten niet gegeten worden (Leviticus 11). Daardoor aten veel Joden niet samen met niet-Joden. Jezus leerde dat het er vooral om gaat wat er uit je hart komt. En God liet Petrus zien dat hij geen mens onrein mocht noemen.", bijbelplaats: "Leviticus 11 · Johannes 2:6 · Marcus 7:3-4, 15 · Handelingen 10:28" },
    { term: "Sabbat", uitleg: "De vaste rustdag in de week, voor Joden de zaterdag. Omdat een Joodse dag bij zonsondergang begint, begint de sabbat al op vrijdagavond en eindigt hij op zaterdagavond. Op die dag werkten de mensen niet, maar namen ze tijd voor God en voor rust. Er waren strenge regels over wat wel en niet mocht — zo streng zelfs dat sommigen vonden dat Jezus de regels overtrad toen Hij op de sabbat iemand beter maakte. Christenen komen meestal op zondag samen, de eerste dag van de week, omdat Jezus op die dag uit de dood opstond.", bijbelplaats: "Marcus 3:1-6 · Lucas 24:1 · Handelingen 20:7" },
    { term: "Sadduceeën", verwijstNaar: "wie-groepen" },
    { term: "Satan (duivel)", uitleg: "Het woord satan betekent \"tegenstander\". Zo noemt de Bijbel de leider van de engelen die zich tegen God hebben gekeerd. Hij is zelf ook zo'n gevallen engel. De andere gevallen engelen heten ook boze geesten of demonen. Hij heet ook de duivel, naar een Grieks woord voor iemand die kwaadspreekt over anderen. In de Bijbel is hij vooral een verleider. In de woestijn probeerde hij Jezus over te halen om iets verkeerds te doen, maar Jezus antwoordde hem steeds met woorden uit de Schrift. In het boek Openbaring verslaat de aartsengel Michaël hem. Jakobus schrijft: als je je tegen hem verzet, vlucht hij van je weg. De Bijbel laat zien dat God veel sterker is: wie bij Jezus hoort, hoeft niet bang te zijn.", bijbelplaats: "Matteüs 4:1-11 · Jakobus 4:7 · 1 Johannes 4:4 · Judas 9 · Openbaring 12:7-9" },
    { term: "Schriftgeleerde", verwijstNaar: "wie-tempel" },
    { term: "Stadhouder (landvoogd)", verwijstNaar: "wie-bestuur" },
    { term: "Synagoge", uitleg: "Het gebouw waar Joodse mensen bij elkaar kwamen om te bidden, te leren en uit de heilige boeken te lezen. Anders dan de tempel was er niet één synagoge: er waren synagogen op veel plaatsen, overal waar Joden samenwoonden. Jezus kwam er vaak en leerde er de mensen. Het Griekse woord <em>synagōgē</em> betekent \"bijeenkomst\": eerst de mensen die samenkwamen, later ook het gebouw.", bijbelplaats: "Lucas 4:16" },
    { term: "Talent", uitleg: "De allergrootste geldmaat: zesduizend daglonen. Daar moest een arbeider zo'n twintig jaar voor werken. Vergelijk je een dagloon met wat iemand nu op een dag verdient, dan is één talent ongeveer een miljoen euro. Als gewicht was een talent zo'n 25 kilo zilver; naar de zilverprijs van nu is dat zo'n €&nbsp;40.000. Het oude Hebreeuwse talent was nog zwaarder: ongeveer 34 kilo.\n\nIn de gelijkenis van de talenten krijgen drie dienaren vijf, twee en één talent (Matteüs 25:15). Dat is vijf miljoen, twee miljoen en één miljoen euro. Ook de dienaar met één talent kreeg dus een enorm bedrag.\n\nIn de gelijkenis van de onbarmhartige dienaar is iemand tienduizend talenten schuldig (Matteüs 18:24). Dat is zo'n tien miljard euro. Het is met opzet een onmogelijk bedrag: je zou er tweehonderdduizend jaar voor moeten werken. Die dienaar krijgt alles kwijtgescholden, maar laat zelf iemand opsluiten die hem honderd denariën schuldig is (Matteüs 18:28): zo'n €&nbsp;15.000 à 20.000. <em>Zie ook: Geld.</em>", bijbelplaats: "Matteüs 18:24, 28; 25:15" },
    { term: "Tempel", uitleg: "Het grote, heilige gebouw in Jeruzalem waar de mensen God vereerden. Let op het verschil met een synagoge: synagogen waren er op veel plaatsen, maar dé tempel was er maar één. In de geschiedenis waren er eigenlijk twee. De eerste werd rond 960 v.Chr. gebouwd door koning Salomo en in 586 v.Chr. verwoest door de Babyloniërs. De tweede werd na de ballingschap herbouwd — voltooid rond 515 v.Chr., onder leiding van Zerubbabel — en eeuwen later door koning Herodes enorm vergroot en verfraaid; dát is de tempel uit Jezus' tijd. Toen Jezus er kwam, werd er al zesenveertig jaar aan gebouwd. In het jaar 70 n.Chr. verwoestten de Romeinen ook die. Zou er ooit een nieuwe tempel komen, dan zou dat dus de derde tempel zijn.", bijbelplaats: "1 Koningen 6:1 · Ezra 6:15 · Johannes 2:20" },
    { term: "Tetrarch (viervorst)", verwijstNaar: "wie-bestuur" },
    { term: "Tiende", uitleg: "Een tiende deel van de oogst of het inkomen, dat je aan God gaf. Daarvan leefden de levieten: zij verzorgden de dienst in de tempel en hadden als enige stam geen eigen land gekregen. Zelf gaven de levieten daar weer een tiende deel van door aan de priesters. Elke drie jaar werd er een tiende in je eigen woonplaats bewaard voor de levieten en voor de vreemdelingen, de wezen en de weduwen. De eerste die in de Bijbel een tiende geeft, is Abraham: hij gaf het aan de priester-koning Melchisedek (Genesis 14:20). Jezus zegt dat de farizeeën zelfs van de kruiden in hun tuin een tiende gaven (Lucas 11:42).", bijbelplaats: "Genesis 14:20 · Numeri 18:21, 26 · Deuteronomium 14:28-29 · Lucas 11:42" },
    { term: "Tollenaar", verwijstNaar: "wie-beroepen" },
    { term: "Vasten", uitleg: "Een tijd lang niet of veel minder eten, om je aandacht helemaal op God te richten. De Wet van Mozes schreef één vastendag per jaar voor: de Grote Verzoendag (Leviticus 16). Later kwamen er andere vastendagen bij, bijvoorbeeld om de verwoesting van Jeruzalem te herdenken. Vrome Joden vastten vaak nog meer; de farizeeër in de gelijkenis van Jezus vastte zelfs twee keer per week (Lucas 18:12). Jezus vastte zelf veertig dagen in de woestijn. Daarom houden veel christenen in de veertig dagen voor Pasen een vastentijd. Vaak doen ze dat op hun eigen manier. Ze laten een tijdje iets lekkers staan, zoals snoep of chocolade. Of ze minderen met iets waar veel van hun tijd en aandacht naartoe gaat, zoals gamen, hun telefoon of sociale media. Het doel blijft hetzelfde: ruimte maken voor God.", bijbelplaats: "Leviticus 16:29 · Matteüs 4:2 · Lucas 18:12" },
    { term: "Verbond", uitleg: "Een bijzondere, plechtige afspraak tussen God en de mensen — sterker dan een gewone belofte, meer als een blijvende band. De Bijbel vertelt over verschillende verbonden, bijvoorbeeld met Noach en met Abraham. Jezus sprak bij het Laatste Avondmaal over een \"nieuw verbond\". <em>Zie ook: Besnijdenis, Kinderen van Abraham.</em>", bijbelplaats: "Genesis 9:9-11; 17:7 · Lucas 22:20" },
    { term: "Vergeving", uitleg: "Iemand iets wat hij verkeerd heeft gedaan niet meer blijven aanrekenen: je laat de boosheid los, en je kunt opnieuw beginnen. Vergeving begint bij God: Hij vergeeft wie spijt heeft en Hem om vergeving vraagt. In het Onzevader vraag je God om vergeving, zoals jij ook anderen vergeeft. Vergeven betekent niet dat je doet alsof er niets gebeurd is: wat verkeerd was, blijft verkeerd. En soms duurt het even voordat je iemand weer kunt vertrouwen.", bijbelplaats: "Matteüs 6:12 · Kolossenzen 3:13 · 1 Johannes 1:9" },
    { term: "Verkondigen", uitleg: "Het goede nieuws over God en Jezus aan mensen vertellen, zodat zo veel mogelijk mensen het horen.", bijbelplaats: "Romeinen 10:14-15" },
    { term: "Verlossing", uitleg: "Bevrijd worden uit iets waar je zelf niet uit kunt komen. In de Bijbel hangt het woord samen met vrijkopen: iemand betaalde een losprijs, en een slaaf of gevangene was vrij. De Bijbel vertelt hoe God Zijn volk verloste uit de slavernij in Egypte. Jezus gebruikt dat beeld zelf: Hij zegt dat Hij gekomen is om Zijn leven te geven als losprijs voor velen. Christenen geloven dat Hij mensen zo verlost van de macht van zonde en dood.", bijbelplaats: "Exodus 6:6 · Marcus 10:45 · Hebreeën 2:14-15" },
    { term: "Verloving", uitleg: "In de tijd van de Bijbel ging trouwen in twee stappen. Eerst kwam de verloving: de afspraak werd officieel vastgelegd, en vanaf dat moment heetten de twee al man en vrouw. Wilden ze toch uit elkaar, dan kon dat alleen met een scheidbrief. Pas na een tijd van voorbereiding, vaak zo'n jaar, haalde de bruidegom zijn bruid op bij haar ouders. Dan werd de bruiloft gevierd en gingen ze samenwonen. Maria en Jozef waren verloofd toen de engel bij Maria kwam.", bijbelplaats: "Matteüs 1:18-25 · Lucas 1:26-27" },
    { term: "Verstrooiing (diaspora)", uitleg: "Zo heet de Joodse gemeenschap buiten het land Israël, verspreid over veel landen. Het Griekse woord <em>diaspora</em> betekent verstrooiing, alsof er zaad over een groot veld is uitgestrooid. In de tijd van Jezus woonden er al heel veel Joden buiten Israël: in Egypte, Babylonië, Klein-Azië, Griekenland en Rome. Op veel plaatsen hadden zij een eigen synagoge, en daar begon Paulus vaak als hij in een nieuwe stad kwam. Jakobus en Petrus schrijven hun brieven aan gelovigen \"in de verstrooiing\". Petrus noemt hen zelfs vreemdelingen: waar ze ook wonen, hun echte thuis is bij God. <em>Zie ook: Synagoge.</em>", bijbelplaats: "Handelingen 2:5-11; 17:1-2 · Jakobus 1:1 · 1 Petrus 1:1; 2:11" },
    { term: "Verzoeking", uitleg: "De verleiding om iets te doen wat niet goed is. Een ander woord ervoor is bekoring. Ook Jezus werd in de woestijn op de proef gesteld, maar Hij gaf er niet aan toe. <em>Zie ook: Satan.</em>", bijbelplaats: "Matteüs 4:1-11" },
    { term: "Verzoening", uitleg: "Weer goedmaken wat kapot was, zodat er weer vrede is. Dat kan tussen mensen. Jezus zegt: wil je een offer brengen en weet je dat iemand iets tegen je heeft, maak het dan eerst met hem goed. In de Bijbel gaat het vooral ook over de band tussen God en mensen, die door de zonde beschadigd is. Paulus schrijft dat God door Christus de wereld met Zichzelf heeft verzoend. <em>Zie ook: Grote Verzoendag, Vergeving.</em>", bijbelplaats: "Matteüs 5:23-24 · 2 Korintiërs 5:18-19" },
    { term: "Vrucht van de Geest", uitleg: "Paulus noemt negen goede eigenschappen die de Heilige Geest in mensen laat groeien: liefde, vreugde, vrede, geduld, vriendelijkheid, goedheid, trouw, zachtmoedigheid en zelfbeheersing. Hij schrijft \"de vrucht\" en niet \"de vruchten\", want de negen horen bij elkaar als één vrucht. Een vrucht maak je niet zelf: die groeit. Zo laat de Geest deze eigenschappen langzaam groeien in wie zich door Hem laat leiden. De vrucht is iets anders dan de gaven van de Geest. Die gaven krijgt ieder op een eigen manier, om anderen te helpen. De vrucht is bedoeld voor alle gelovigen. In de oude Latijnse Bijbel staan er twaalf. Daarom spreekt de katholieke traditie van twaalf vruchten van de Geest. <em>Zie ook: Gave, Heilige Geest.</em>", bijbelplaats: "Galaten 5:22-23 · 1 Korintiërs 12:4-11" },
    { term: "Wedergeboorte", uitleg: "Opnieuw geboren worden: niet als baby, maar uit God. Jezus zei tegen Nikodemus dat je opnieuw geboren moet worden om het Koninkrijk van God binnen te gaan. Nikodemus begreep er niets van: hoe kan een volwassen mens nu opnieuw geboren worden? Jezus legde uit dat Hij een nieuw begin bedoelde, uit water en Geest. Paulus zegt het op een andere manier: wie bij Christus hoort, is een nieuwe schepping. Christenen verbinden de wedergeboorte met de doop, met tot geloof komen, of met allebei. <em>Zie ook: Doop.</em>", bijbelplaats: "Johannes 3:3-5 · 2 Korintiërs 5:17 · Galaten 6:15 · Titus 3:5" },
    { term: "Wederkomst", uitleg: "Met de wederkomst bedoelen christenen dat Jezus aan het einde van de tijd terugkomt. Paulus gebruikt daarvoor het Griekse woord <span class=\"grieks\">παρουσία</span> (<em>parousia</em>), dat \"komst\" of \"aanwezigheid\" betekent. Het woord kon ook gebruikt worden voor het officiële bezoek van een koning of keizer aan een stad. De stad maakte zich klaar om de belangrijke bezoeker feestelijk te ontvangen. Soms werden er zelfs speciale munten geslagen ter herinnering aan zo'n bezoek. Zo kijkt Paulus uit naar de komst van Jezus, de Koning. <em>Zie ook: Maranata.</em>", bijbelplaats: "1 Tessalonicenzen 2:19; 4:15" },
    { term: "Weduwe", uitleg: "Een vrouw van wie de man gestorven is. In de tijd van de Bijbel had een vrouw meestal geen eigen inkomen, dus een weduwe kon snel arm worden. Daarom zegt de Wet van Mozes dat je voor weduwen, wezen en vreemdelingen moet zorgen: bij de oogst liet je iets op het veld liggen, zodat zij het konden oprapen. Zo raapte Ruth, zelf een weduwe, aren op het veld van Boaz. Jezus zag een arme weduwe twee muntjes in de offerkist van de tempel gooien, en zei dat zij het meeste had gegeven. In de eerste gemeente in Jeruzalem kregen weduwen elke dag eten, en Tabita in Joppe maakte kleren voor hen. Paulus schrijft aan Timoteüs hoe de gemeente voor weduwen zorgt, en dat zij zelf dag en nacht bidden. Jakobus noemt het zorgen voor weduwen en wezen zelfs zuivere godsdienst.", bijbelplaats: "Deuteronomium 24:19-21 · Ruth 2:2-3 · Marcus 12:41-44 · Handelingen 6:1; 9:36-39 · 1 Timoteüs 5:3-5 · Jakobus 1:27" },
    { term: "Wet (de Wet)", uitleg: "De regels die God via Mozes aan het volk Israël gaf, zoals de Tien Geboden. Met \"de Wet\" worden ook de eerste vijf boeken van de Bijbel bedoeld; Joden noemen die de Tora. Daarin staan niet alleen geboden, maar ook de verhalen over de schepping, Abraham en Mozes. In de tijd van Jezus was de Wet voor Joden heel belangrijk, en men sprak veel over hoe je de geboden goed naleeft.", bijbelplaats: "Lucas 24:44" },
    { term: "Wijzen uit het oosten", verwijstNaar: "wie-groepen" },
    { term: "Wonder", uitleg: "Iets bijzonders dat je niet op een gewone manier kunt verklaren, en dat laat zien hoe groot Gods kracht is. In de evangeliën doet Jezus veel wonderen: Hij maakt zieken beter, stilt een storm en geeft blinden hun zicht terug. Een wonder is in de Bijbel meestal ook een teken: het wil iets duidelijk maken.", bijbelplaats: "Marcus 4:35-41; 10:46-52 · Johannes 2:11" },
    { term: "Zaligspreking", uitleg: "Een van de uitspraken van Jezus die beginnen met \"Gelukkig…\" of \"Zalig…\", over wie het bij God écht goed heeft. Van dat \"Zalig\" komt de naam. Jezus sprak ze uit tijdens een beroemde toespraak op een berg, de Bergrede. Lucas vertelt ze ook, in een toespraak op een vlak stuk land. Vaak draaien ze de gewone verwachting om: juist wie het moeilijk heeft, wordt gelukkig genoemd.", bijbelplaats: "Matteüs 5:3-12 · Lucas 6:20-23" },
    { term: "Zalven", uitleg: "Iemand met olie insmeren of olie over zijn hoofd gieten. In Israël was dat een teken dat God iemand uitkoos voor een bijzondere taak. Koningen werden gezalfd, zoals David door Samuël, en ook priesters. Daarom heet de beloofde koning \"de Gezalfde\": in het Hebreeuws Messias, in het Grieks Christus. Olie werd ook gebruikt om zieken en gewonden te verzorgen, zoals de barmhartige Samaritaan deed. Jakobus schrijft dat de oudsten van de gemeente voor een zieke bidden en hem in de naam van de Heer met olie zalven. <em>Zie ook: Messias.</em>", bijbelplaats: "Exodus 29:7 · 1 Samuël 16:13 · Lucas 10:34 · Jakobus 5:14" },
    { term: "Zegenen", uitleg: "Iemand namens God het goede toewensen, vaak met woorden of met een hand op het hoofd. Jezus legde kinderen de handen op en zegende hen. Aan het eind van een kerkdienst krijgen de mensen vaak een zegen mee, soms met woorden die al in het boek Numeri staan.", bijbelplaats: "Numeri 6:24-26 · Marcus 10:16" },
    { term: "Zendeling", uitleg: "Iemand die eropuit gestuurd wordt om anderen over Jezus te vertellen, dichtbij of ver weg. Katholieken zeggen meestal missionaris. Paulus was zo iemand.", bijbelplaats: "Handelingen 13:2-3" },
    { term: "Zonde", uitleg: "Alles wat stukgaat tussen mensen onderling en tussen mensen en God: iets verkeerds doen, tegen wat goed is en tegen wat God wil. Het Griekse woord voor zonde, <em>hamartia</em>, en het Hebreeuwse <em>chata</em> hebben ook te maken met \"je doel missen\", alsof je met een pijl op de roos mikt en ernaast schiet. Zo kun je zonde zien: je leeft anders dan God het bedoelt.", bijbelplaats: "Romeinen 3:23" },
    { term: "Zout", uitleg: "In de tijd van Jezus was zout heel belangrijk. Je gaf er eten smaak mee, en je kon er vis en vlees mee bewaren, want koelkasten waren er nog niet. Veel zout kwam in brokken van de oever van de Dode Zee. Daar zitten ook gips en kalk in. Werd zo'n brok vochtig, dan spoelde het echte zout eruit en bleef er smakeloos gruis over, dat alleen nog op de paden werd gestrooid. Jezus zegt tegen Zijn leerlingen: \"Jullie zijn het zout van de aarde.\" Zoals zout het eten lekker maakt en goed houdt, zo mogen zij goed zijn voor de wereld om hen heen.", bijbelplaats: "Matteüs 5:13 · Lucas 14:34-35" },
];
// --- Wie is wie: Tempel en synagoge (13 termen, alfabetisch) ----------------
const ONTDEK_WIE_TEMPEL = [
    { term: "Geldwisselaar", uitleg: "Pelgrims kwamen van heinde en verre naar de tempel in Jeruzalem en hadden geld uit allerlei landen bij zich. De tempelbelasting moest echter met één bepaald soort zilveren munt worden betaald. Geldwisselaars wisselden het geld om, tegen betaling, en zaten met hun tafels in de voorhof van de tempel. Jezus gooide hun tafels om, omdat het huis van Zijn Vader geen markt mocht zijn.", bijbelplaats: "Johannes 2:14-16 · Matteüs 17:24; 21:12" },
    { term: "Hoge Raad (Sanhedrin)", uitleg: "De hoogste Joodse raad, in Jeruzalem. Het woord Sanhedrin komt van het Griekse <em>synedrion</em>: \"samen zitten\". Volgens de Joodse overlevering had hij eenenzeventig leden: hogepriesters, oudsten van het volk en schriftgeleerden, onder wie farizeeën en sadduceeën. De hogepriester was de voorzitter. De raad besliste over geloofszaken en rechtszaken onder Joden, maar de Romeinen hadden het laatste woord. Jezus moest Zich voor de Hoge Raad verantwoorden, en later moesten Petrus, Johannes en Paulus dat ook. Nikodemus en Jozef van Arimatea zaten er zelf in.", bijbelplaats: "Marcus 14:55 · Lucas 23:50-51 · Johannes 3:1; 7:50 · Handelingen 5:27; 23:1" },
    { term: "Hogepriester", uitleg: "De belangrijkste priester van Israël, die de leiding had over de tempel in Jeruzalem. Alleen hij mocht in het allerheiligste komen, één keer per jaar, op de Grote Verzoendag. Hij bracht daar een offer, voor zijn eigen zonden en die van het volk. De brief aan de Hebreeën ziet daarin een beeld van Jezus, die als hogepriester Zijn eigen leven gaf. Het Griekse woord is <em>archiereus</em>. Het begin, <em>archi-</em>, betekent \"hoogste\" of \"eerste\"; daar komt ons \"aarts-\" vandaan, zoals in aartsengel en aartsvader. <em>Zie ook: Grote Verzoendag, Offer.</em>", bijbelplaats: "Matteüs 26:57 · Hebreeën 9:7, 11-12" },
    { term: "Hogepriesters (overpriesters)", uitleg: "Het meervoud van hogepriester. Toch was er maar één hogepriester tegelijk. Het meervoud gaat over een hele groep: de hogepriester van dat moment, de hogepriesters van vroeger zoals Annas, en de hoofden van de voornaamste priesterfamilies. Daarom zeggen sommige vertalingen hogepriesters en andere overpriesters. Samen hadden ze de leiding over de tempel en veel macht in Jeruzalem. Toen de wijzen uit het oosten naar de pasgeboren koning vroegen, riep koning Herodes de hogepriesters en schriftgeleerden bij elkaar om te horen waar de Messias geboren zou worden.", bijbelplaats: "Matteüs 2:4 · Johannes 18:13" },
    { term: "Leviet", uitleg: "Iemand uit de stam Levi. Levi was een van de twaalf zonen van Jakob, en zijn nakomelingen vormden een van de twaalf stammen van Israël. Mozes en zijn broer Aäron hoorden ook bij deze stam. God koos de stam Levi uit om Hem te dienen: eerst bij de heilige tent in de woestijn, de tabernakel, en later in de tempel. Daarom kregen de levieten in het beloofde land geen eigen stamgebied. Ze leefden van een tiende deel van de oogst, dat de andere stammen hun gaven. De nakomelingen van Aäron werden priester. De andere levieten hielpen in de tempel: ze bewaakten de poorten, zongen en maakten muziek, en zorgden dat alles klaarstond voor de diensten. In de gelijkenis van de barmhartige Samaritaan loopt een leviet de gewonde man voorbij. Barnabas, de reisgenoot van Paulus, was ook een leviet.", bijbelplaats: "Numeri 3:5-9; 18:21-24 · Lucas 10:32 · Handelingen 4:36" },
    { term: "Oudsten van het volk", uitleg: "De hoofden van de voorname families in Jeruzalem. Ze hadden gezag omdat ze ervaren en invloedrijk waren, en ze zaten samen met de hogepriesters en de schriftgeleerden in de Hoge Raad. In de evangeliën worden die drie groepen vaak samen genoemd. Het zijn andere oudsten dan in de eerste christelijke gemeenten. <em>Zie ook: Oudste.</em>", bijbelplaats: "Matteüs 21:23 · Marcus 11:27" },
    { term: "Priester", uitleg: "In de tijd van de Bijbel was een priester iemand die in de tempel dienst deed: hij bracht offers aan God en zegende het volk. De priesters waren allemaal nakomelingen van Aäron, de broer van Mozes. God had Aäron en zijn zonen uitgekozen als priesters, en dat ging over van vader op zoon. Aäron hoorde bij de stam Levi; de andere mannen uit die stam hielpen in de tempel als leviet. De belangrijkste van hen was de hogepriester. In de Katholieke Kerk is een priester vandaag iemand die gewijd is om de mis te leiden en te zorgen voor de gelovigen in een parochie. Ook de orthodoxe kerken kennen priesters. <em>Zie ook: Hogepriester, Leviet, Offer, Tempel.</em>", bijbelplaats: "Exodus 28:1 · Lucas 1:5, 8-9" },
    { term: "Rabbi (rabboeni)", uitleg: "Een aanspreekvorm die \"mijn meester\" of \"mijn leraar\" betekent, voor iemand die les gaf in de Schrift. De leerlingen van Jezus spraken Hem zo aan, en ook andere mensen deden dat. Rabboeni is een nog persoonlijkere vorm: zo noemde Maria Magdalena Jezus toen ze Hem na Zijn opstanding herkende. Nu is een rabbijn de leraar en leider van een Joodse gemeente.", bijbelplaats: "Johannes 1:38; 20:16" },
    { term: "Schriftgeleerde", uitleg: "Een echte kenner van de heilige boeken: iemand die ze grondig bestudeerde en aan anderen uitlegde, een beetje als een professor van de Bijbel van toen. Schriftgeleerden hadden veel aanzien en kwamen in de evangeliën vaak in gesprek — en in discussie — met Jezus.", bijbelplaats: "Marcus 12:28" },
    { term: "Synagogedienaar", uitleg: "Een helper in de synagoge. Hij bewaarde de boekrollen, gaf ze aan wie ging voorlezen en borg ze daarna weer op. Toen Jezus in Nazaret uit de profeet Jesaja had voorgelezen, gaf Hij de rol terug aan de dienaar en ging zitten.", bijbelplaats: "Lucas 4:17, 20" },
    { term: "Synagogeoverste", uitleg: "De man die de leiding had over de synagoge, het gebouw waar Joden elke sabbat samenkwamen om te bidden en uit de Schrift te lezen. Hij zorgde dat de samenkomsten goed verliepen en vroeg wie er zou voorlezen of spreken. Een synagogeoverste hoefde geen priester te zijn: de offerdienst van de priesters was alleen in de tempel in Jeruzalem. De bekendste synagogeoverste in de Bijbel is Jaïrus, die Jezus om hulp vroeg voor zijn dochtertje.", bijbelplaats: "Marcus 5:22 · Handelingen 13:15; 18:8" },
    { term: "Tempelwacht (tempeloverste)", uitleg: "De tempel in Jeruzalem had een eigen wacht van levieten. Zij bewaakten de poorten en zorgden voor orde. Hun hoofd was de tempeloverste, na de hogepriester een van de belangrijkste priesters. De tempelwacht was erbij toen Jezus gevangen werd genomen, en later namen ze ook de apostelen mee.", bijbelplaats: "Lucas 22:52 · Handelingen 4:1; 5:26" },
    { term: "Wetgeleerde", uitleg: "Iemand die de Wet van Mozes heel goed kende en uitlegde hoe je volgens die Wet moest leven. In de evangeliën betekent het bijna hetzelfde als schriftgeleerde; vooral Lucas gebruikt dit woord. Het was een wetgeleerde die Jezus vroeg: \"Wie is mijn naaste?\" Daarop vertelde Jezus de gelijkenis van de barmhartige Samaritaan. <em>Zie ook: Schriftgeleerde, Wet.</em>", bijbelplaats: "Lucas 10:25, 29" }
];

// --- Wie is wie: Groepen en stromingen (13 termen, alfabetisch) -------------
const ONTDEK_WIE_GROEPEN = [
    { term: "Epicureeërs en stoïcijnen", uitleg: "Twee groepen Griekse filosofen die Paulus in Athene tegenkwam. Ze gingen op de markt met hem in gesprek en namen hem mee naar de Areopagus: de belangrijke raad van Athene, genoemd naar de heuvel waar hij oorspronkelijk vergaderde. Daar moest Paulus uitleggen wat hij leerde. De epicureeërs volgden de leraar Epicurus: volgens hen was het doel van het leven een rustig bestaan, zonder angst en pijn, en bemoeiden de goden zich niet met mensen. De stoïcijnen waren genoemd naar de Stoa, een zuilengang in Athene waar hun eerste leraar lesgaf. Zij leerden dat je kalm moest blijven, wat er ook gebeurde. Als je nu zegt dat iemand ergens stoïcijns onder blijft, bedoel je nog steeds dat hij heel rustig blijft. In zijn toespraak haalde Paulus zelfs een Griekse dichter aan, om bij hun eigen denken aan te sluiten.", bijbelplaats: "Handelingen 17:18, 28" },
    { term: "Farizeeën", uitleg: "Een Joodse groep die het heel serieus nam om precies volgens Gods regels te leven, tot in de kleinste details. Op zich knap, maar in de evangeliën botsen de farizeeën vaak met Jezus: volgens Hem ging het hun te veel om de regels en te weinig om de mensen daarachter. Hun naam komt van het Hebreeuwse <em>perushim</em>: \"de afgezonderden\". Niet alle farizeeën stonden tegenover Jezus. Nikodemus was een farizeeër, Gamaliël nam het in de Hoge Raad op voor de apostelen, en ook Paulus was farizeeër geweest.", bijbelplaats: "Matteüs 23:2-3 · Marcus 2:24 · Johannes 3:1 · Handelingen 5:34-39 · Filippenzen 3:5" },
    { term: "Godvrezenden", uitleg: "Mensen die niet Joods waren, maar wel in de God van Israël geloofden. Ze kwamen naar de synagoge, baden tot God en probeerden naar Zijn geboden te leven, maar ze werden niet helemaal Joods. De Romeinse honderdman Cornelius was zo iemand, en ook Lydia, de purperverkoopster. Ook onder hen kwamen mensen tot geloof in Jezus: ze kenden de God van Israël immers al. <em>Zie ook: Heidenen, Proselieten.</em>", bijbelplaats: "Handelingen 10:2; 13:16; 16:14" },
    { term: "Grieksgezinden (Hellenisten)", uitleg: "Joden die Grieks spraken. Vaak waren ze opgegroeid buiten het land Israël, in steden waar iedereen Grieks sprak. Andere Joden spraken Aramees, de taal van Jezus. In de eerste gemeente in Jeruzalem klaagden de Grieksgezinden dat hun weduwen werden vergeten bij de dagelijkse uitdeling van eten. Daarom werden er zeven mannen gekozen om daarvoor te zorgen, onder wie Stefanus.", bijbelplaats: "Handelingen 6:1-5" },
    { term: "Heidenen", uitleg: "In de Bijbel: mensen die niet bij het Joodse volk hoorden — het betekent gewoon \"niet-Joden\". De meesten vereerden andere goden, maar sommigen geloofden al in de God van Israël, zoals de godvrezenden. Het was geen scheldwoord, gewoon een aanduiding. Bijzonder is dat Jezus juist ook heidenen hielp — iets wat veel mensen toen verbaasde. Paulus noemt zichzelf later zelfs de apostel van de heidenen.", bijbelplaats: "Matteüs 8:10 · Marcus 7:26 · Romeinen 11:13" },
    { term: "Herodianen", uitleg: "Aanhangers van de familie van koning Herodes, die met de Romeinen samenwerkte. We weten maar weinig over hen. In de evangeliën trekken ze op met de farizeeën, een opvallend tweetal, want die dachten over veel dingen heel anders. Samen probeerden ze Jezus in de val te lokken, met de vraag of je belasting aan de keizer moest betalen.", bijbelplaats: "Marcus 3:6; 12:13-14" },
    { term: "Nikolaïeten", uitleg: "Een groep in de gemeenten van Efeze en Pergamum, waarover het boek Openbaring schrijft. Jezus prijst de gemeente van Efeze omdat die niets van hun daden moest hebben. Wat de nikolaïeten precies leerden, vertelt de Bijbel niet. Openbaring noemt hen wel in één adem met mensen die meededen aan feesten ter ere van afgoden.", bijbelplaats: "Openbaring 2:6, 14-15" },
    { term: "Proselieten", uitleg: "Mensen die niet Joods geboren waren, maar helemaal Joods waren geworden. Het Griekse woord <em>prosēlytos</em> betekent \"iemand die erbij gekomen is\". Ze hielden de hele Wet van Mozes en hoorden echt bij het Joodse volk. Met Pinksteren waren er ook proselieten in Jeruzalem die de apostelen in hun eigen taal hoorden spreken. Nikolaüs uit Antiochië, een van de zeven helpers uit de eerste gemeente, was een proseliet. Het verschil met godvrezenden: die geloofden in dezelfde God, maar werden niet helemaal Joods. <em>Zie ook: Godvrezenden.</em>", bijbelplaats: "Handelingen 2:10-11; 6:5" },
    { term: "Sadduceeën", uitleg: "Een groep voorname Joden, vaak priesters, rond de tempel. Hun naam wordt meestal in verband gebracht met Sadok, de hogepriester in de tijd van koning David en koning Salomo; de belangrijkste priesterfamilies stamden van hem af. Als groep ontstonden ze zo'n honderdvijftig jaar voor de geboorte van Jezus, in dezelfde tijd als de farizeeën. De sadduceeën hielden zich aan de geschreven Wet van Mozes en wezen de uitleg en gewoonten af die de farizeeën daaraan hadden toegevoegd. Ze geloofden niet in een opstanding uit de dood — en daarin verschilden ze juist van de farizeeën. Omdat ze de tempel bestuurden, werkten ze nauw samen met de Romeinen. Toen de tempel in het jaar 70 werd verwoest, verdween ook deze groep.", bijbelplaats: "1 Koningen 2:35 · Matteüs 22:23 · Handelingen 23:8" },
    { term: "Samaritanen", uitleg: "Het volk van Samaria, het gebied tussen Galilea in het noorden en Judea in het zuiden. De Samaritanen geloofden ook in de God van Israël, maar ze vereerden Hem op hun eigen berg, de Gerizim, en niet in de tempel in Jeruzalem. Van de Bijbel namen ze alleen de eerste vijf boeken aan. Joden en Samaritanen gingen daarom meestal niet met elkaar om. Juist daardoor vielen de verhalen van Jezus zo op: Hij praatte met een Samaritaanse vrouw bij een waterput, en in Zijn gelijkenis is het een Samaritaan die de gewonde man helpt. Ook nu leven er nog Samaritanen: een kleine duizend mensen.", bijbelplaats: "Johannes 4:9, 20 · Lucas 10:33" },
    { term: "Tovenaars", uitleg: "Mensen die beweerden met geheime krachten en spreuken wonderen te kunnen doen of de toekomst te kunnen zien. In Samaria maakte de tovenaar Simon veel indruk op de mensen. Toen hij zag wat de apostelen deden, wilde hij de kracht van de Heilige Geest kopen. Daarom heet het kopen of verkopen van iets heiligs, zoals een kerkelijk ambt, nu nog \"simonie\". Op Cyprus probeerde de tovenaar Elymas de Romeinse proconsul van het geloof af te houden. In het Grieks staat hier hetzelfde woord als bij de wijzen uit het oosten, maar bij hen bedoelt Matteüs geleerden die de sterren bestudeerden. <em>Zie ook: Wijzen uit het oosten.</em>", bijbelplaats: "Handelingen 8:9, 18-20; 13:6-8" },
    { term: "Wijzen uit het oosten", uitleg: "Geleerden die de sterren bestudeerden. Ze kwamen uit het oosten, misschien uit Perzië of Babylonië. Ze zagen een bijzondere ster en reisden naar Jeruzalem om de pasgeboren koning van de Joden te zoeken. Ze brachten goud, wierook en mirre mee. Matteüs noemt geen aantal, maar vanwege de drie geschenken spreekt men al heel lang van drie wijzen. Later werden ze ook koningen genoemd, omdat in de Psalmen staat dat koningen geschenken zullen brengen. In de westerse overlevering heten ze Caspar, Melchior en Balthasar. Volgens een beschrijving uit de vroege middeleeuwen was Melchior een oude man met een lange witte baard, die goud bracht. Caspar was jong en had nog geen baard; hij bracht wierook. Balthasar had een donkere huid en een volle baard, en bracht mirre. Waar ieder vandaan kwam, vertellen de oude verhalen verschillend. Vaak hoor je dat Melchior uit Perzië kwam, Caspar uit India en Balthasar uit Arabië, maar andere verhalen noemen weer andere landen. Later zag men in hen de drie werelddelen die men toen kende, Europa, Azië en Afrika: zo kwamen alle volken het kind eren. In veel kerken wordt hun bezoek gevierd op Driekoningen, op 6 januari.", bijbelplaats: "Matteüs 2:1-11 · Psalm 72:10" },
    { term: "Zeloten (ijveraars)", uitleg: "Het woord zeloot betekent \"ijveraar\": iemand die zich met hart en ziel voor iets inzet. Zeloten waren Joden die vonden dat Israël alleen God als koning mocht hebben en dat de Romeinen weg moesten, desnoods met geweld. Toen Jezus nog een kind was, kwam Judas uit Galilea al met zo'n groep in opstand tegen de Romeinen. In de oorlog tegen Rome die in het jaar 66 begon, noemde een groep strijders zich ook echt de zeloten; dat vertelt de Joodse geschiedschrijver Josefus. Een van de twaalf apostelen was zo'n ijveraar: Simon de Zeloot. In Matteüs en Marcus heet hij Simon de Kananeeër; dat is hetzelfde woord in het Aramees, en het heeft niets met het land Kanaän te maken. Opvallend is dat Jezus in dezelfde groep van twaalf ook Matteüs koos, een tollenaar die belasting inde voor Herodes Antipas, de bondgenoot van Rome.", bijbelplaats: "Matteüs 10:4 · Lucas 6:15 · Handelingen 1:13; 5:37" }
];

// --- Wie is wie: Bestuur en rechtspraak (12 termen, alfabetisch) -------------
const ONTDEK_WIE_BESTUUR = [
    { term: "Aziarchen (bestuurders van Asia)", uitleg: "Belangrijke en rijke mannen uit de provincie Asia. Ze organiseerden grote feesten en spelen, ook ter ere van de keizer. Asia was toen de naam van een Romeinse provincie in het westen van het huidige Turkije, met Efeze als belangrijkste stad, en niet het werelddeel Azië. Tijdens het oproer in Efeze lieten enkele Aziarchen Paulus weten dat hij niet naar het theater moest gaan. Ze waren vrienden van hem: Paulus had dus ook vrienden op hoge posten.", bijbelplaats: "Handelingen 19:31" },
    { term: "Etnarch", uitleg: "Een vorst die over een volk regeert, maar zonder de titel koning. Het woord betekent letterlijk \"heerser over een volk\". Na de dood van Herodes de Grote gaven de Romeinen zijn zoon Archelaüs deze titel, met als gebied Judea, Samaria en Idumea, het land ten zuiden van Judea. Een etnarch stond hoger dan een tetrarch, maar lager dan een koning. In veel bijbels lees je toch dat Archelaüs \"koning\" was over Judea, maar die titel had hij officieel niet. Hij regeerde zo slecht dat de Romeinen hem na tien jaar afzetten. Een overzicht van alle heersers uit deze familie staat bij De familie Herodes.", bijbelplaats: "Matteüs 2:22" },
    { term: "Gerechtsdienaar", uitleg: "Een dienaar van de rechtbank, die uitvoerde wat de rechter besliste, bijvoorbeeld iemand naar de gevangenis brengen. Jezus noemt hem in de Bergrede: maak het op tijd goed met je tegenstander, anders kom je bij de rechter en de gerechtsdienaar terecht. In Filippi, een stad die als een stukje Rome werd bestuurd, liepen de gerechtsdienaars met een bundel staven als teken van hun gezag. Zij kwamen melden dat Paulus en Silas vrij waren. Maar Paulus liet weten dat ze Romeinse burgers waren, en dat de bestuurders hen dan zelf maar moesten komen halen. <em>Zie ook: Kolonie.</em>", bijbelplaats: "Matteüs 5:25 · Handelingen 16:35-39" },
    { term: "Keizer", uitleg: "De hoogste heerser van het Romeinse Rijk. Het woord komt van Caesar, de familienaam van Julius Caesar; de keizers na hem namen die naam aan als titel. In het Latijn sprak je Caesar uit als \"kaisar\", en daar komt ons woord keizer vandaan. Drie keizers worden in het Nieuwe Testament bij naam genoemd: Augustus, die de volkstelling liet houden toen Jezus werd geboren; Tiberius, in wiens tijd Johannes de Doper begon te preken; en Claudius, die de Joden uit Rome liet vertrekken. Jezus zei dat je de keizer moest geven wat van de keizer is, en God wat van God is. En toen Paulus zei dat hij zich op de keizer beriep, was dat keizer Nero.", bijbelplaats: "Lucas 2:1; 3:1 · Marcus 12:17 · Handelingen 18:2; 25:11" },
    { term: "Koning (onder Rome)", uitleg: "In de tijd van het Nieuwe Testament was een koning in het land Israël geen vrije vorst. Hij regeerde in dienst van Rome: Rome benoemde hem, hij moest trouw zijn aan de keizer, en Rome kon hem ook weer afzetten. Herodes de Grote kreeg van de Romeinen de titel \"koning van de Joden\". Hij liet de tempel in Jeruzalem prachtig verbouwen. Toen de wijzen uit het oosten naar de pasgeboren koning van de Joden vroegen, schrok hij dan ook: die titel was van hem. Later werden ook zijn kleinzoon Herodes Agrippa en diens zoon Agrippa koning. Voor die laatste hield Paulus in Caesarea een verdediging. Omdat de Bijbel verschillende van hen gewoon Herodes noemt, is het soms puzzelen wie wie is. Een overzicht van alle heersers uit deze familie staat bij De familie Herodes. <em>Zie ook: Tetrarch.</em>", bijbelplaats: "Matteüs 2:1-3 · Handelingen 12:1; 25:13" },
    { term: "Pleitbezorger (advocaat)", uitleg: "Iemand die voor een ander het woord doet bij een rechter, zoals een advocaat nu. Toen Paulus voor de stadhouder Felix terechtstond, nam de hogepriester Ananias een pleitbezorger mee: Tertullus. Die begon met veel mooie woorden over Felix, en beschuldigde Paulus daarna van onrust stoken. Sommige vertalingen noemen Tertullus een redenaar. In de eerste brief van Johannes wordt Jezus zelf onze pleitbezorger bij de Vader genoemd: iemand die voor ons opkomt. Andere vertalingen zeggen daar \"voorspraak\".", bijbelplaats: "Handelingen 24:1-5 · 1 Johannes 2:1" },
    { term: "Proconsul", uitleg: "De bestuurder van een rustige Romeinse provincie, aangesteld door de Romeinse senaat. In onrustige gebieden, zoals Judea, benoemde de keizer zelf een bestuurder, met soldaten erbij. Paulus ontmoette twee proconsuls. Op Cyprus was dat Sergius Paulus, die tot geloof kwam. In Achaje, het zuiden van Griekenland, was dat Gallio, de broer van de beroemde filosoof Seneca. Toen de Joden van Korinte Paulus bij hem aanklaagden, wilde Gallio er niets mee te maken hebben. In Delfi is een steen gevonden met zijn naam erop; daardoor weten we vrij precies wanneer Paulus in Korinte was. <em>Zie ook: Stadhouder.</em>", bijbelplaats: "Handelingen 13:7, 12; 18:12-17" },
    { term: "Stadhouder (landvoogd)", uitleg: "Een bestuurder die namens de Romeinse keizer de baas was over een gebied. In Judea regeerde eerst Archelaüs, een zoon van Herodes. Hij regeerde zo slecht dat Rome hem afzette. Vanaf het jaar 6 bestuurde Rome Judea zelf, met een stadhouder. In de tijd van Jezus was dat Pontius Pilatus. Zijn echte Latijnse titel was prefect: dat staat op een steen met zijn naam die in Caesarea is gevonden. Alleen van het jaar 41 tot 44 was er even geen stadhouder, want toen was Herodes Agrippa koning over het hele land. Daarna stuurde Rome weer stadhouders. Twee van hen noemt de Bijbel: Felix en Festus. Voor hen stond Paulus terecht in Caesarea. Het woord kennen we ook uit onze eigen geschiedenis: Willem van Oranje werd in 1559 door de koning van Spanje als stadhouder aangesteld. Het is hetzelfde woord, maar het was een ander ambt.", bijbelplaats: "Matteüs 2:22; 27:2 · Handelingen 12:1; 24:1-10, 27; 25:1-12" },
    { term: "Stadsbestuurders (politarchen)", uitleg: "In Tessalonica heetten de bestuurders van de stad politarchen. Het woord komt van <em>polis</em>, stad, en <em>archōn</em>, leider. Van <em>polis</em> komen ook onze woorden politiek en politie. Toen er onrust ontstond over Paulus en Silas, sleepte een woedende menigte hun gastheer Jason voor deze stadsbestuurders. Die lieten Jason pas gaan nadat hij borg had betaald. Het woord politarch staat nergens anders in de Bijbel en komt in oude boeken bijna niet voor, maar op oude stenen in de stad zelf is het vaak gevonden. Lucas gebruikte dus precies het woord dat ze daar zelf gebruikten.", bijbelplaats: "Handelingen 17:6-9" },
    { term: "Stadssecretaris (stadsschrijver)", uitleg: "Een belangrijke ambtenaar in een Griekse stad; in Efeze was hij zelfs de hoogste. Hij hield de besluiten en verslagen bij en leidde de volksvergadering. In Efeze brak een groot oproer uit tegen Paulus: de zilversmeden waren bang dat ze minder beeldjes van de godin Artemis zouden verkopen. De hele stad stroomde naar het theater. Daar bracht de stadssecretaris de menigte tot rust: wie een klacht had, moest die maar naar de rechter brengen. Dat theater staat er nog steeds; er pasten zo'n vijfentwintigduizend mensen in.", bijbelplaats: "Handelingen 19:35-41" },
    { term: "Stadsthesaurier (stadsrentmeester)", uitleg: "De man die het geld van een stad beheerde. In zijn brief aan de Romeinen laat Paulus de groeten doen van Erastus, de stadsthesaurier van Korinte. In Korinte is bij het theater een stenen plaveisel gevonden met een opschrift: een zekere Erastus had het als stadsbestuurder op eigen kosten laten leggen. Of het dezelfde man is, weten we niet zeker, maar het zou goed kunnen.", bijbelplaats: "Romeinen 16:23" },
    { term: "Tetrarch (viervorst)", uitleg: "Een vorst die over een deel van een land regeert. Tetrarch, in het Nederlands viervorst, betekende eerst \"heerser over een vierde deel van een land\". In de tijd van Jezus was het gewoon de titel van een vorst die onder Rome regeerde en lager stond dan een koning. Hoeveel gebieden hij had, maakte niet uit: Herodes Antipas had er twee, Lysanias maar één. Het rijk van koning Herodes de Grote werd verdeeld onder zijn zonen, en de Romeinen gaven twee van hen de titel tetrarch en niet die van koning. Herodes Antipas werd zo tetrarch van Galilea en Perea. In Galilea groeide Jezus op, en daar trok Hij de meeste tijd rond. Een overzicht van alle heersers uit deze familie staat bij De familie Herodes.", bijbelplaats: "Lucas 3:1" }
];

// --- Wie is wie: Leger en bewaking (6 termen, alfabetisch) -------------------
const ONTDEK_WIE_LEGER = [
    { term: "Cohort (afdeling)", uitleg: "Een afdeling van het Romeinse leger van zo'n vijfhonderd soldaten; tien cohorten samen vormden een legioen. Een cohort stond onder leiding van een overste, en daaronder had elke honderdman zijn eigen groep. De honderdman Cornelius hoorde bij de Italiaanse afdeling. De honderdman Julius, die Paulus naar Rome bracht, hoorde bij de keizerlijke afdeling. Oudere vertalingen zeggen hier soms \"bende\", maar dat betekent gewoon een groep soldaten.", bijbelplaats: "Handelingen 10:1; 27:1" },
    { term: "Gevangenbewaarder (cipier)", uitleg: "Iemand die de gevangenen bewaakte. Als er een ontsnapte, kon hij daar zelf zwaar voor gestraft worden. In Filippi zaten Paulus en Silas midden in de nacht in de gevangenis God te loven met liederen. Toen kwam er een aardbeving, en alle deuren sprongen open. De gevangenbewaarder schrok vreselijk, want hij dacht dat iedereen gevlucht was. Maar Paulus riep dat ze er allemaal nog waren. Die nacht kwam de gevangenbewaarder met zijn hele huis tot geloof. Hij waste de wonden van Paulus en Silas en gaf hun te eten.", bijbelplaats: "Handelingen 16:23-34" },
    { term: "Honderdman (centurio)", uitleg: "Een Romeinse officier met een eigen groep soldaten. Het woord zegt het al: in het begin waren dat er honderd, later meestal tachtig. In het Latijn heette hij centurio, van <em>centum</em>, honderd. Opvallend is hoe vaak honderdmannen in het Nieuwe Testament er goed afkomen. In Kafarnaüm vroeg een honderdman Jezus om zijn zieke knecht te genezen, en Jezus zei dat Hij in Israël bij niemand zo'n groot geloof had gevonden. Cornelius werd met zijn hele huis gedoopt, nadat Petrus hem over Jezus had verteld. En de honderdman Julius, die Paulus naar Rome bracht, beschermde hem toen het schip verging.", bijbelplaats: "Matteüs 8:5-10 · Handelingen 10:1, 34-48; 27:1, 43" },
    { term: "Legioen", uitleg: "De grootste afdeling van het Romeinse leger: zo'n vijfduizend soldaten. Daarom werd het woord ook gebruikt voor een enorm aantal. Toen Jezus een man bevrijdde die bezeten was door boze geesten, vroeg Hij hoe hij heette. \"Legioen,\" zei de man, \"want we zijn met velen.\" En toen Jezus gevangen werd genomen, zei Hij tegen Petrus dat Zijn Vader Hem meer dan twaalf legioenen engelen zou kunnen sturen.", bijbelplaats: "Matteüs 26:53 · Marcus 5:9" },
    { term: "Overste (tribuun)", uitleg: "Een hoge Romeinse officier, de baas van een cohort. In het Grieks heet hij letterlijk \"aanvoerder van duizend\". In Jeruzalem woonde de overste Claudius Lysias met zijn soldaten in de burcht Antonia, vlak naast de tempel. Toen een woedende menigte Paulus in de tempel aanviel, rende hij met zijn soldaten naar beneden en haalde Paulus weg. Later hoorde hij dat Paulus Romeins burger was. Hij vertelde dat hij zelf veel geld voor dat burgerrecht had betaald, maar Paulus had het al van geboorte. Toen een neef van Paulus een geheim plan tegen hem ontdekte, liet de overste Paulus 's nachts met honderden soldaten en ruiters naar de stadhouder in Caesarea brengen.", bijbelplaats: "Handelingen 21:31-33; 22:28; 23:16-26" },
    { term: "Pretorium", uitleg: "Eerst was het pretorium de tent van een Romeinse veldheer. Later heette zo ook het paleis waar een Romeinse bestuurder woonde en recht sprak. Soms bedoelde men er ook de soldaten van de garde mee. In het pretorium van Pilatus in Jeruzalem werd Jezus door de soldaten bespot. In Caesarea werd Paulus bewaakt in het pretorium van Herodes. En vanuit de gevangenis schreef Paulus aan de gemeente in Filippi dat het hele pretorium wist dat hij gevangen zat omdat hij Christus volgde. Sommige vertalingen zeggen daar \"de keizerlijke garde\".", bijbelplaats: "Matteüs 27:27 · Handelingen 23:35 · Filippenzen 1:13" }
];

// --- Wie is wie: Taken in de eerste gemeenten (9 termen, alfabetisch) --------
const ONTDEK_WIE_GEMEENTEN = [
    { term: "Apostel", uitleg: "Het woord betekent \"gezant\" of \"boodschapper\", van het Griekse <em>apostolos</em>: iemand die wordt uitgezonden. In de oudheid was een apostel geen gewone postbode, maar een officiële afgezant — zoals een ambassadeur — die namens een koning op pad ging; zijn woorden golden als de woorden van de koning zelf. Zo was het ook bij Jezus. Hij koos twaalf van Zijn leerlingen (discipelen) uit en zond hen uit om Zijn boodschap te verspreiden en zieken te genezen; vanaf dat moment waren zij Zijn apostelen. Hij zei tegen hen: wie jullie ontvangt, ontvangt Mij. Toen de apostelen een opvolger voor Judas zochten, moest dat iemand zijn die Jezus vanaf het begin had gevolgd en Hem na de opstanding had gezien. Paulus hoorde niet bij de twaalf en had Jezus tijdens Zijn leven op aarde niet gevolgd. Toch noemde hij zich apostel, omdat de opgestane Jezus hém op weg naar Damascus persoonlijk had uitgekozen en uitgezonden. Ook Barnabas wordt in Handelingen apostel genoemd.", bijbelplaats: "Matteüs 10:40 · Marcus 3:14 · Handelingen 1:21-22; 14:14 · 1 Korintiërs 15:8-9" },
    { term: "Diaken", uitleg: "Het Griekse woord <em>diakonos</em> betekent \"dienaar\". Paulus groet in zijn brief aan de Filippenzen de opzieners en de diakens, en aan Timoteüs schrijft hij waar een goede diaken aan moet voldoen. Ook Febe wordt genoemd: zij diende de gemeente van Kenchreeën, de havenstad van Korinte. Sommige vertalingen noemen haar dienares, andere diaken. Handelingen vertelt over zeven mannen die werden gekozen om te zorgen voor de dagelijkse uitdeling van eten, zodat de apostelen tijd hielden voor gebed en verkondiging. Het woord diaken staat daar niet, maar veel kerken zien in hen de eerste diakens. Ook nu kennen de kerken diakens. In de Katholieke Kerk is een diaken gewijd en mag hij onder meer dopen, preken en voorgaan bij een huwelijk. Bij een katholiek huwelijk geven de bruid en de bruidegom elkaar het sacrament; de diaken of priester is de getuige namens de kerk en zegent hen. Ook de orthodoxe kerken hebben gewijde diakens, die helpen bij de viering. In protestantse kerken en veel evangelische gemeenten zorgen diakens vooral voor mensen die hulp nodig hebben, en zij halen de collecte op.", bijbelplaats: "Handelingen 6:1-6 · Romeinen 16:1 · Filippenzen 1:1 · 1 Timoteüs 3:8" },
    { term: "Discipel (leerling)", uitleg: "Een leerling die met zijn meester meetrok en van hem leerde. \"Discipel\" en \"leerling\" betekenen hetzelfde. Ook Johannes de Doper had discipelen; twee van hen gingen met Jezus mee. Jezus had veel discipelen; uit die grote groep koos Hij een kleinere groep apostelen die Hij eropuit stuurde.", bijbelplaats: "Johannes 1:35-37 · Lucas 6:13" },
    { term: "Evangelist", uitleg: "Iemand die het evangelie, het goede nieuws over Jezus, aan anderen vertelt en daarvoor vaak rondreist. Het Griekse <em>euangelion</em> betekent \"goed nieuws\": <em>eu</em> is goed, en een <em>angelos</em> is een bode. Van dat laatste woord komt ook ons woord engel: een bode van God. Paulus noemt evangelisten naast apostelen, profeten, herders en leraars. De bekendste evangelist in Handelingen is Filippus, een van de zeven helpers uit de eerste gemeente. Hij vertelde in Samaria over Jezus en doopte onderweg een kamerheer uit Ethiopië. Let op: dat is een andere Filippus dan de apostel. Later zijn ook Matteüs, Marcus, Lucas en Johannes de vier evangelisten gaan heten, naar de vier evangeliën die hun namen dragen. <em>Zie ook: Evangelie.</em>", bijbelplaats: "Handelingen 8:5, 38; 21:8 · Efeziërs 4:11" },
    { term: "Herder (in de gemeente)", uitleg: "In de Bijbel is de herder een beeld voor iemand die voor anderen zorgt, zoals een herder voor zijn schapen. Jezus noemt Zichzelf de goede herder, die Zijn leven geeft voor de schapen. Paulus noemt herders als een taak in de gemeente, en Petrus vraagt de oudsten om goed te zorgen voor de kudde van God. Het Latijnse woord voor herder is <em>pastor</em>. Daar komen onze woorden pastoor en pastor vandaan: de pastoor van een parochie en de pastor van een gemeente heten dus eigenlijk herder.", bijbelplaats: "Johannes 10:11 · Efeziërs 4:11 · 1 Petrus 5:2" },
    { term: "Leraar", uitleg: "Iemand die anderen uitlegt wat God zegt en hoe je als gelovige leeft. Jezus werd vaak \"Rabbi\" genoemd: dat betekent leraar. Paulus noemt leraars naast apostelen, profeten, evangelisten en herders. Jakobus waarschuwt dat leraar zijn een grote verantwoordelijkheid is. Ook nu geven in de kerken veel mensen les over het geloof, bijvoorbeeld bij de catechese, de zondagsschool of de kinderwoorddienst.", bijbelplaats: "Johannes 1:38 · Efeziërs 4:11 · Jakobus 3:1" },
    { term: "Opziener", uitleg: "Iemand die toezicht houdt; van het Griekse <em>episkopos</em>. Via het Latijn is daar later ons woord \"bisschop\" uit ontstaan. In de brieven van Paulus gaat het om iemand die leiding gaf aan een plaatselijke gemeente of kerk. Hoe die taak er nu uitziet, verschilt per kerk. In de Katholieke Kerk is de bisschop de leider van een bisdom: een gebied met veel parochies. Katholieken zien de bisschoppen als opvolgers van de apostelen. In veel protestantse kerken houden ouderlingen toezicht op de gemeente; sommige, zoals de lutherse en de anglicaanse kerk, kennen ook bisschoppen. <em>Zie ook: Bisschop, Gemeente, Kerk.</em>", bijbelplaats: "Filippenzen 1:1 · 1 Timoteüs 3:1-2" },
    { term: "Oudste (ouderling)", uitleg: "Een ervaren gelovige die samen met anderen leiding geeft aan een gemeente. Het woord betekent eigenlijk \"oudere\", van het Griekse <em>presbyteros</em>. Paulus vraagt Titus om in elke stad zulke oudsten aan te stellen. In veel protestantse kerken houden ouderlingen nog steeds toezicht op de gemeente en zorgen ze voor de mensen in de gemeente. Ook veel evangelische gemeenten en pinkstergemeenten worden geleid door oudsten. <em>Zie ook: Bisschop, Opziener.</em>", bijbelplaats: "Handelingen 14:23 · Titus 1:5" },
    { term: "Profeet (profetes)", uitleg: "Iemand die namens God spreekt. Geen waarzegger met een glazen bol: een profeet voorspelt niet zomaar wat er gaat gebeuren, maar roept de mensen vooral op om naar God te luisteren — ook als ze dat liever niet horen. Een waarschuwing is meestal een laatste kans om het anders te doen. Toen de profeet Jona aankondigde dat de stad Nineve zou vergaan, kregen de inwoners spijt en veranderden ze hun leven — en toen liet God het onheil niet doorgaan. Dat laat zien dat God het aangekondigde onheil eigenlijk niet wíl: liever ziet Hij dat mensen veranderen. (Jona baalde daar trouwens flink van.) Ook in het Nieuwe Testament zijn er profeten: de oude profetes Anna in de tempel, Agabus, die een hongersnood voorzei, en de vier dochters van Filippus. Paulus noemt profeteren een gave van de Heilige Geest, die de gemeente opbouwt en bemoedigt. In pinkstergemeenten en veel evangelische gemeenten heeft die gave weer een belangrijke plek.", bijbelplaats: "Ezechiël 33:11 · Jona 3:4-10 · Lucas 2:36 · Handelingen 11:27-28; 21:9 · 1 Korintiërs 14:3" }
];

// --- Wie is wie: Beroepen en werk (15 termen, alfabetisch) -------------------
const ONTDEK_WIE_BEROEPEN = [
    { term: "Bouwmeester", uitleg: "Iemand die een bouwwerk ontwerpt en de leiding heeft over het bouwen. Het Griekse woord is <em>architektōn</em>, en daar komt ons woord architect vandaan. Paulus vergelijkt zichzelf met een wijze bouwmeester: hij legde in Korinte het fundament van de gemeente, en dat fundament is Jezus Christus. Anderen bouwden daarop verder. In de brief aan de Hebreeën wordt God zelf de bouwmeester genoemd van de stad waar Abraham naar uitkeek.", bijbelplaats: "1 Korintiërs 3:10-11 · Hebreeën 11:10" },
    { term: "Dagloner", uitleg: "Een arbeider zonder vaste baan. Hij stond 's ochtends op het marktplein te wachten tot iemand hem voor één dag inhuurde, en kreeg 's avonds zijn loon: één denarie, het gewone loon voor een dag werken. In de Wet van Mozes stond dat je een dagloner zijn loon nog dezelfde dag moest geven, want hij had het nodig om te eten. In de gelijkenis van de arbeiders in de wijngaard krijgen alle dagloners hetzelfde loon, ook wie pas aan het eind van de dag begon.", bijbelplaats: "Deuteronomium 24:14-15 · Matteüs 20:1-16" },
    { term: "Herbergier", uitleg: "De eigenaar van een herberg: een eenvoudig logement langs de weg, waar reizigers konden overnachten, soms samen met hun dieren. In de gelijkenis van de barmhartige Samaritaan brengt de Samaritaan de gewonde man naar een herberg. Hij geeft de herbergier twee denariën en belooft dat hij op de terugweg betaalt als het meer kost.", bijbelplaats: "Lucas 10:34-35" },
    { term: "Leerlooier", uitleg: "Iemand die van dierenhuiden leer maakte. Het was zwaar werk dat erg stonk. Daarom lag een leerlooierij meestal aan de rand van de stad of aan het water. In Joppe logeerde Petrus bij Simon de leerlooier, in een huis aan zee. Op het dak van dat huis kreeg Petrus een visioen waarin God hem leerde dat hij geen mens onrein mocht noemen. Daarna ging hij het huis binnen van Cornelius, een Romeinse officier.", bijbelplaats: "Handelingen 9:43; 10:6, 9-16, 28" },
    { term: "Pachter", uitleg: "Iemand die een stuk land of een wijngaard huurde van de eigenaar. Hij bewerkte het land zelf, en als huur gaf hij de eigenaar een deel van de oogst. Jezus vertelde een gelijkenis over pachters die de eigenaar zijn deel niet wilden geven: de knechten die het kwamen ophalen, sloegen ze en stuurden ze met lege handen weg. Daarmee liet Hij zien hoe de leiders van het volk omgingen met de boodschappers van God.", bijbelplaats: "Marcus 12:1-12" },
    { term: "Pottenbakker", uitleg: "Iemand die van klei potten, kruiken en schalen maakte, op een draaiende schijf. Zolang de klei nog nat is, kan de pottenbakker hem opnieuw vormen als er iets misgaat. De profeet Jeremia keek in de werkplaats van een pottenbakker en hoorde God zeggen: zoals klei in de hand van de pottenbakker, zo zijn jullie in Mijn hand. Paulus gebruikt hetzelfde beeld in zijn brief aan de Romeinen.", bijbelplaats: "Jeremia 18:1-6 · Romeinen 9:21" },
    { term: "Purperverkoopster", uitleg: "Een vrouw die handelde in purperen stof. Purper is een diepe kleur tussen rood en paars in, ongeveer zo: <span class=\"naslag-kleurvlak\" style=\"background:#66023C\" role=\"img\" aria-label=\"purper\"></span> De duurste purperverf werd gemaakt van zeeslakken; voor een beetje verf had je duizenden slakken nodig. Daarom was die purperen stof heel duur, en droegen vooral koningen en rijke mensen het, zoals de rijke man in een gelijkenis van Jezus. Met verf van planten kon men stof ook een purperen kleur geven, en dat was veel goedkoper. Het woord purper komt trouwens van die zeeslak: in het Latijn heette hij <em>purpura</em>. In Filippi ontmoette Paulus Lydia, een purperverkoopster uit de stad Tyatira. Ze vereerde God al, en toen ze Paulus hoorde, kwam ze met haar hele huis tot geloof. Daarna nodigde ze Paulus en zijn reisgenoten uit om bij haar te logeren.", bijbelplaats: "Lucas 16:19 · Handelingen 16:14-15" },
    { term: "Schrijver (van brieven)", uitleg: "Iemand die voor een ander brieven opschreef. Schrijven was vakwerk: je zat gebogen over een vel papyrus, met een rietpen en inkt, en schreef op wat de ander hardop zei. Paulus dicteerde zijn brieven meestal zo. In de brief aan de Romeinen doet de schrijver, Tertius, zelfs een eigen groet (Romeinen 16:22). Het slot schreef Paulus vaak zelf, als een handtekening (2 Tessalonicenzen 3:17; Galaten 6:11).", bijbelplaats: "Romeinen 16:22 · Galaten 6:11 · 2 Tessalonicenzen 3:17" },
    { term: "Stuurman en scheepseigenaar", uitleg: "De stuurman bestuurde het schip, de scheepseigenaar was de baas ervan. Toen Paulus als gevangene naar Rome werd gebracht, waarschuwde hij dat het te gevaarlijk was om nog verder te varen. Maar de honderdman luisterde liever naar de stuurman en de scheepseigenaar. Het schip kwam in een zware storm terecht en liep vast bij Malta; toch kwam iedereen er levend vanaf, zoals Paulus had gezegd. Jakobus schrijft dat een klein roer een groot schip de kant op stuurt die de stuurman wil. Zo stuurt ook onze kleine tong ons hele leven.", bijbelplaats: "Handelingen 27:10-11, 41-44 · Jakobus 3:4-5" },
    { term: "Tentenmaker", uitleg: "Iemand die tenten maakte, van leer of van stof van geitenhaar. Paulus had dat vak geleerd, net als het echtpaar Aquila en Priscilla, bij wie hij in Korinte woonde en werkte. Zo verdiende Paulus zijn eigen brood en hoefde hij de gemeenten niet tot last te zijn. Een tent was toen heel gewoon: reizigers, herders en soldaten sliepen erin.", bijbelplaats: "Handelingen 18:2-3; 20:34 · 1 Tessalonicenzen 2:9" },
    { term: "Timmerman", uitleg: "In het Grieks staat hier <em>tektōn</em>: een vakman die bouwt, met hout, maar ook met steen. Dat is dus een breder vak dan een timmerman nu: eerder een bouwvakker en meubelmaker tegelijk. Jozef was zo'n vakman, en Jezus werkte zelf ook in dat vak. De mensen in Nazaret zeiden daarom verbaasd: is dat niet de timmerman, de zoon van Maria? Justinus, een christelijke schrijver uit de tweede eeuw, vertelt dat Jezus ploegen en jukken maakte.", bijbelplaats: "Matteüs 13:55 · Marcus 6:3" },
    { term: "Tollenaar", uitleg: "Een belastingontvanger die tol en belasting ophaalde voor de Romeinen, of in Galilea voor Herodes Antipas, die met Rome samenwerkte. Veel mensen zagen hem als een verrader, en hij rekende vaak stiekem een beetje te veel — handig voor zijn eigen portemonnee. Zacheüs in Jericho was zelfs een oppertollenaar, de baas van andere tollenaars. Toch koos Jezus er één als leerling uit: Matteüs, die later zelfs een evangelie schreef.", bijbelplaats: "Matteüs 9:9 · Lucas 3:12-13; 19:2" },
    { term: "Volder", uitleg: "Iemand die wol en stof schoonmaakte en bleekte. Hij waste de stof, stampte erop en maakte hem met speciale middelen zo wit mogelijk. Toen Jezus op de berg van gedaante veranderde, werden Zijn kleren zo stralend wit als geen volder op aarde ze kon maken.", bijbelplaats: "Marcus 9:3" },
    { term: "Wijngaardenier (wijnbouwer)", uitleg: "Iemand die een wijngaard verzorgt: hij snoeit de wijnstokken, bindt ze op en oogst de druiven. Jezus zei: Ik ben de ware wijnstok, en Mijn Vader is de wijngaardenier. Hij snoeit de ranken, zodat ze meer vrucht dragen. In een andere gelijkenis vraagt een wijngaardenier de eigenaar om een vijgenboom die geen vruchten draagt nog één jaar de tijd te geven.", bijbelplaats: "Johannes 15:1-2 · Lucas 13:6-9" },
    { term: "Zilversmid", uitleg: "Iemand die voorwerpen van zilver maakte. In Efeze stond de beroemde tempel van de godin Artemis, een van de zeven wereldwonderen. De zilversmid Demetrius verdiende goed aan zilveren tempeltjes van Artemis, die pelgrims kochten. Toen door Paulus veel mensen niet meer in afgoden geloofden, was hij bang dat zijn handel zou verdwijnen. Hij riep de andere ambachtslieden bij elkaar, en zo brak er een groot oproer uit in de stad.", bijbelplaats: "Handelingen 19:23-29" }
];

// --- Wie is wie: Huishouden en dienst (7 termen, alfabetisch) ----------------
const ONTDEK_WIE_HUISHOUDEN = [
    { term: "Deurwachter (portier)", uitleg: "Iemand die bij de deur of poort van een huis of binnenplaats de wacht hield en besliste wie er binnen mocht. In rijke huizen deed vaak een slaaf of slavin dat werk. Toen Jezus gevangen was genomen, vroeg de deurwachteres van de hogepriester aan Petrus of hij ook een van Zijn leerlingen was, en Petrus zei van niet. Veel vrolijker is het verhaal van Rhode. Toen Petrus uit de gevangenis was bevrijd en 's nachts aanklopte, was zij zo blij dat ze vergat de deur open te doen en eerst naar binnen rende om het te vertellen.", bijbelplaats: "Johannes 18:16-17 · Handelingen 12:13-16" },
    { term: "Kamerheer (hoveling)", uitleg: "Een hoge dienaar aan het hof van een koning of koningin. De bekendste in de Bijbel is de kamerheer uit Ethiopië, die de hele schatkist van de koningin beheerde. Ethiopië was toen het rijk ten zuiden van Egypte, ongeveer waar nu Soedan ligt, en Kandake was geen naam maar de titel van de koningin. Op de terugweg uit Jeruzalem las hij in zijn wagen uit de profeet Jesaja. Filippus legde hem uit dat het over Jezus ging, en nog onderweg liet de kamerheer zich dopen. Sommige vertalingen noemen hem een eunuch. Zo noemde men mannen die door een ingreep geen kinderen konden krijgen; zulke mannen kregen vaak een hoge functie aan een hof. Soms was het ook gewoon de titel van een hoge hofdienaar. Ook koning Herodes Agrippa had een kamerheer: Blastus, de vertrouwde dienaar die het dichtst bij de koning stond. De steden Tyrus en Sidon hadden ruzie met Herodes, maar ze waren voor hun voedsel van zijn land afhankelijk. Daarom zochten ze eerst Blastus op en kregen hem aan hun kant, zodat hij een goed woordje voor hen deed. Daarna kregen ze een audiëntie, en daar hield Herodes de toespraak waarbij het volk riep: \"Dit is de stem van een god!\" Op datzelfde moment werd hij ziek, omdat hij God niet de eer had gegeven, en kort daarna stierf hij. Blastus laat zien hoe het aan een hof ging: wie iets van de koning wilde, ging eerst naar zijn kamerheer.", bijbelplaats: "Handelingen 8:26-39; 12:20-23" },
    { term: "Rentmeester", uitleg: "Iemand die namens de eigenaar een huis of landgoed beheerde: hij regelde het geld, de voorraden en het werk van de knechten. Het Griekse woord is <em>oikonomos</em>, \"die het huis regelt\". Van hetzelfde woord komt <em>oikonomia</em>, het regelen van het huis, en daaruit is ons woord economie ontstaan. Jezus vertelde over een oneerlijke rentmeester die ontslagen zou worden en snel de schulden van anderen verlaagde, zodat ze later voor hem zouden zorgen. De eigenaar prees niet zijn oneerlijkheid, maar wel dat hij slim vooruitdacht. Paulus noemt zichzelf en de andere apostelen rentmeesters van Gods geheimen, en schrijft dat een rentmeester vooral betrouwbaar moet zijn.", bijbelplaats: "Lucas 16:1-8 · 1 Korintiërs 4:1-2" },
    { term: "Schuldeiser", uitleg: "Iemand die geld heeft uitgeleend en het terug wil hebben; wie het geld leende, heet de schuldenaar. Wie zijn schuld niet kon betalen, kwam in grote problemen: hij kon in de gevangenis belanden of zelfs als slaaf worden verkocht. Jezus vertelde over een schuldeiser die twee mensen hun schuld kwijtschold, de een vijfhonderd denariën en de ander vijftig, en vroeg wie van de twee hem het meest zou liefhebben. In het Onzevader bidden christenen dat God hun schulden vergeeft, zoals zij anderen vergeven.", bijbelplaats: "Matteüs 6:12; 18:25 · Lucas 7:41-43" },
    { term: "Slaaf (knecht)", uitleg: "In het Romeinse Rijk waren heel veel mensen slaaf: ze hoorden bij een eigenaar en moesten voor hem werken. Een slaaf was niet vrij: hij kon verkocht en gestraft worden. Je kon slaaf worden doordat je als krijgsgevangene werd verkocht, doordat je je schulden niet kon betalen, of doordat je ouders al slaaf waren. Met huidskleur had het niets te maken. Sommige slaven deden zwaar werk, andere hadden belangrijke taken, als rentmeester, leraar of arts. Huisslaven in de stad werden geregeld vrijgelaten. In Israël moest een Hebreeuwse slaaf na zes jaar worden vrijgelaten (Exodus 21:2). Het Griekse woord <em>doulos</em> wordt in de ene vertaling met slaaf vertaald, in de andere met knecht of dienaar. Paulus schreef een brief aan Filemon over diens slaaf Onesimus, die bij Paulus christen was geworden. Hoe Onesimus bij Paulus terechtkwam, vertelt de brief niet. Al sinds de vroege kerk wordt gezegd dat hij was weggelopen. Andere uitleggers denken dat hij Paulus zelf opzocht, om te helpen bij een ruzie met zijn meester. Paulus vroeg Filemon om Onesimus terug te ontvangen als een geliefde broer. Want, schreef Paulus, in Christus zijn slaaf en vrije één. <em>Zie ook: Tuchtmeester, Verlossing.</em>", bijbelplaats: "Exodus 21:2 · Galaten 3:28 · Filemon 10-16" },
    { term: "Tuchtmeester (opvoeder)", uitleg: "In rijke Griekse en Romeinse gezinnen had een jongen een eigen begeleider, vaak een slaaf. Die bracht hem naar school, lette erop dat hij zich goed gedroeg en hield hem streng in de gaten tot hij volwassen was. Hij was dus niet de leraar, maar de bewaker onderweg. Het Griekse woord is <em>paidagōgos</em>, \"kindergeleider\", en daar komt ons woord pedagoog vandaan. Paulus schrijft dat de Wet van Mozes zo'n tuchtmeester was, tot Christus kwam.", bijbelplaats: "Galaten 3:24-25 · 1 Korintiërs 4:15" },
    { term: "Voogden en beheerders", uitleg: "Een rijke vader kon bepalen dat zijn zoon pas vanaf een bepaalde leeftijd zelf over zijn erfenis mocht beslissen. Tot die tijd zorgde een voogd voor het kind, en een beheerder voor het geld en de bezittingen. Paulus gebruikt dat beeld in zijn brief aan de Galaten: zolang de erfgenaam klein is, verschilt hij nauwelijks van een slaaf, ook al is alles van hem. Zo waren de mensen vóór Christus, schrijft Paulus; door Hem zijn ze kinderen van God geworden.", bijbelplaats: "Galaten 4:1-7" }
];

// --- Wie is wie: De familie Herodes (artikel met tabel) ----------------------
const ONTDEK_WIE_HERODES = [
    { kader: "In het Nieuwe Testament kom je zes heersers uit één familie tegen: de familie van koning Herodes. Ze waren geen vrije vorsten, maar regeerden in dienst van Rome. Rome benoemde hen, ze moesten trouw zijn aan de keizer en de orde bewaren, en wie dat niet goed deed, kon door Rome worden afgezet. Hier zie je wie wie was, en wanneer." },
    { item: "Herodes de Grote was koning over het hele land toen Jezus werd geboren. De Romeinen hadden hem die titel gegeven. Hij liet de tempel in Jeruzalem prachtig verbouwen, en bij hem kwamen de wijzen uit het oosten op bezoek." },
    { item: "Na zijn dood verdeelden de Romeinen zijn rijk onder drie van zijn zonen. Archelaüs kreeg Judea, Samaria en Idumea, Herodes Antipas kreeg Galilea en het gebied aan de overkant van de Jordaan, en Filippus kreeg de gebieden ten noordoosten van het meer van Galilea. Jozef vertrouwde Archelaüs niet en ging daarom met Maria en Jezus in Galilea wonen. Archelaüs regeerde zo slecht dat de Romeinen hem na tien jaar afzetten. Vanaf toen bestuurden de Romeinen Judea zelf: de keizer stuurde er steeds een Romeinse stadhouder heen, die na een aantal jaren door een volgende werd opgevolgd. De bekendste van hen is Pontius Pilatus, die er van het jaar 26 tot 36 was, in de tijd dat Jezus rondtrok." },
    { item: "Zo had Jezus met twee heersers te maken. In Galilea, waar Hij opgroeide, regeerde Herodes Antipas; in Jeruzalem had de Romeinse stadhouder Pilatus het voor het zeggen. Bij Zijn proces stuurde Pilatus Hem daarom ook even naar Herodes Antipas." },
    { item: "Antipas wilde graag echt koning worden. Zijn vrouw Herodias spoorde hem aan. In het jaar 39 reisde hij naar keizer Caligula in Italië om die titel te vragen. Maar zijn neef Agrippa had hem al bij de keizer zwartgemaakt. Antipas kreeg de kroon niet: hij werd verbannen naar Gallië, waar nu Frankrijk ligt, en zijn land ging naar Agrippa." },
    { item: "Die Agrippa, voluit Herodes Agrippa, was een kleinzoon van Herodes de Grote. In de tijd van de apostelen werd hij nog één keer koning over het hele land. Hij is de koning Herodes die Petrus gevangen liet zetten. Zijn zoon heette ook Agrippa en werd later koning over gebieden in het noorden. Voor hem verdedigde Paulus zich in Caesarea. Omdat vader en zoon dezelfde naam hadden, worden ze Agrippa I en Agrippa II genoemd." },
    { tabel: {
        koppen: ["Wanneer", "Wie", "Titel en gebied", "In de Bijbel"],
        rijen: [
            ["tot 4 v.Chr.", "Herodes de Grote", "koning over het hele land", "Matteüs&nbsp;2:1"],
            ["4 v.Chr. – 6 n.Chr.", "Archelaüs", "etnarch van Judea, Samaria en Idumea", "Matteüs&nbsp;2:22"],
            ["4 v.Chr. – 39 n.Chr.", "Herodes Antipas", "tetrarch van Galilea en Perea", "Lucas&nbsp;3:1;&nbsp;23:7"],
            ["4 v.Chr. – 34 n.Chr.", "Filippus", "tetrarch in het noordoosten", "Lucas&nbsp;3:1"],
            ["6 – 41 en vanaf 44 n.Chr.", "Romeinse stadhouders, zoals Pilatus", "bestuurders van Judea", "Matteüs&nbsp;27:2"],
            ["41 – 44 n.Chr.", "Herodes Agrippa I", "weer koning over het hele land", "Handelingen&nbsp;12:1"],
            ["vanaf 50 n.Chr.", "Agrippa II, zijn zoon", "koning in het noorden", "Handelingen&nbsp;25:13"]
        ]
    } },
    { noot: "Drie van hen heten in de Bijbel gewoon Herodes: Herodes de Grote, Herodes Antipas en Herodes Agrippa. Kijk dus bij elk verhaal goed welke Herodes er bedoeld wordt." }
];

// --- Hoe leefden ze toen ----------------------------------------------------
// Het kadertje dat vroeger boven het hele Maten-scherm stond; nu één keer,
// als inleiding boven de drie onderwerpen.
const ONTDEK_HOE_INLEIDING = "Sommige maten kennen we vrij precies, andere niet — dan zeggen we dat er eerlijk bij. Geld vergelijken we het liefst via het dagloon: wat een gewone arbeider op één dag verdiende. Een dag werken toen en een dag werken nu kun je goed naast elkaar leggen, en daarom zetten we er soms een bedrag in euro's bij. Het blijft wel een indruk: het leven was toen heel anders, en wat je voor je geld kon kopen ook.";

const ONTDEK_GELD = [
    { noot: "Reken je dit heel ruw om naar Nederland in 2026, met een flinke marge, dan kom je ongeveer op de bedragen hieronder — uitgaand van een dagloon van zo'n 150 à 200 euro. Exacte bedragen zijn het niet, maar ze geven je wel een idee. Bij zilveren munten staat ook wat alleen het zilver nu waard zou zijn, naar de zilverprijs van het najaar van 2026 (zo'n €&nbsp;1,55 per gram). Die prijs gaat op en neer." },

    { kop: "Romeins geld" },
    { noot: "Het geld van de keizer" },
    { item: "<span class=\"naslag-term\">Quadrans</span> — €&nbsp;2 à 3, een vierenzestigste dagloon, ongeveer acht minuten werken (Matteüs 5:26)." },
    { item: "<span class=\"naslag-term\">As</span> — €&nbsp;10 à 12, een zestiende dagloon, ongeveer een half uur werken. Voor één as kocht je twee mussen, en tóch vergeet God er geen enkele van (Matteüs 10:29). In het Grieks heet deze munt assarion. In veel bijbels staat \"stuiver\" of \"duit\"." },
    { item: "<span class=\"naslag-term\">Denarie</span> — €&nbsp;150 à 200, het loon voor één hele dag werken. Naar zilver: ongeveer €&nbsp;6. Dat verschil is groot: het zilver zelf is bijna niets waard, maar het was het loon van een hele dag werk. Een zilveren muntje van zo'n vier gram met het hoofd van de keizer erop. Jezus vroeg om zo'n munt toen Hem gevraagd werd of je belasting moest betalen (Matteüs 22:19). In de gelijkenis van de arbeiders krijgt iedereen er één voor een dag werken (Matteüs 20:2)." },

    { kop: "Grieks geld" },
    { noot: "Het geld van de handel" },
    { item: "<span class=\"naslag-term\">Lepton</span> — €&nbsp;1 à 2, een honderdachtentwintigste dagloon. Een van de kleinste muntjes die er waren: een koperen muntje dat in Judea zelf werd geslagen. <em>Lepton</em> is het Griekse woord ervoor. De arme weduwe gaf er twee, en Jezus zei dat zij het meeste had gegeven (Marcus 12:42, Lucas 21:2). Twee lepta zijn samen precies een quadrans. In oudere Nederlandse bijbels heet dit muntje een penning. Maar diezelfde bijbels noemen ook de denarie een penning, en de quadrans, en het muntje waarvoor je twee mussen kocht. Dat komt doordat penning daar geen naam van één munt is, maar gewoon \"geldstuk\" betekent — een keuze die vierhonderd jaar geleden goed te begrijpen was, omdat de vertalers de muntnamen gebruikten die hun lezers kenden. In de kanttekeningen leggen ze er netjes bij uit wat elke munt waard was. Alleen wie de kanttekening niet leest, denkt al snel dat het overal om kleingeld gaat." },
    { item: "<span class=\"naslag-term\">Drachme</span> — €&nbsp;150 à 200, ongeveer één dagloon. Naar zilver: ongeveer €&nbsp;6. Bijna hetzelfde waard als een denarie. De vrouw die haar tiende drachme kwijtraakt, keert daarvoor haar hele huis om (Lucas 15:8)." },
    { item: "<span class=\"naslag-term\">Didrachme</span> — €&nbsp;300 à 400, twee daglonen. Naar zilver: ongeveer €&nbsp;12. Twee drachmen, en precies het bedrag van de tempelbelasting (Matteüs 17:24)." },
    { item: "<span class=\"naslag-term\">Stater</span> — €&nbsp;600 à 800, vier daglonen. Naar zilver: ongeveer €&nbsp;20. Petrus vond er een in de bek van een vis, genoeg voor de tempelbelasting van hen beiden (Matteüs 17:27)." },
    { item: "<span class=\"naslag-term\">Pond</span> — €&nbsp;15.000 à 20.000, honderd daglonen: ruim drie maanden werken. Naar zilver: ongeveer €&nbsp;600. Tien dienaren krijgen er elk één om mee te handelen (Lucas 19:13). In het Grieks heet dit een mina." },
    { item: "<span class=\"naslag-term\">Talent</span> — de allergrootste geldmaat: zesduizend daglonen. Met een dagloon van zo'n €&nbsp;150 à 200 is één talent ongeveer een miljoen euro. Daar zou een arbeider vijftien tot twintig jaar voor moeten werken. Als gewicht was een talent zo'n 25 kilo zilver; naar de zilverprijs van nu is dat zo'n €&nbsp;40.000. Het oude Hebreeuwse talent was nog zwaarder: ongeveer 34 kilo." },
    { item: "In de gelijkenis van de talenten krijgen drie dienaren vijf, twee en één talent (Matteüs 25:15). Dat is vijf miljoen, twee miljoen en één miljoen euro. Ook de dienaar met één talent kreeg dus een enorm bedrag." },
    { item: "In de gelijkenis van de onbarmhartige dienaar is iemand tienduizend talenten schuldig (Matteüs 18:24). Dat is zo'n tien miljard euro. Het is met opzet een onmogelijk bedrag: je zou er tweehonderdduizend jaar voor moeten werken. Die dienaar krijgt alles kwijtgescholden, maar laat zelf iemand opsluiten die hem honderd denariën schuldig is (Matteüs 18:28): zo'n €&nbsp;15.000 à 20.000." },

    { kop: "Tempelgeld" },
    { noot: "Geld apart" },
    { item: "In de tijd van Jezus betaalde iedere volwassen Joodse man één keer per jaar een halve sikkel voor de tempel. Die halve sikkel komt al voor in het Oude Testament, als bijdrage bij een volkstelling (Exodus 30:13); later werd het een vaste bijdrage, elk jaar. Dat bedrag was toen twee daglonen: €&nbsp;300 à 400. In het Nieuwe Testament heet die belasting daarom de didrachme — twee drachmen (Matteüs 17:24)." },
    { item: "Maar betalen mocht alleen met één bepaald soort zilvergeld. Pelgrims kwamen met munten uit allerlei landen; daarom zaten er geldwisselaars op het tempelplein, en daarom kon je er niet omheen (Matteüs 21:12)." },
    { item: "Wat de Bijbel er niet bij zegt: met wélk geld er dan wél betaald werd. Dat weten we uit andere bronnen. De Misjna, een Joods boek van rond het jaar 200, noemt zilvergeld uit de stad Tyrus, en archeologen hebben grote schatten met zulke munten gevonden. Ze hadden een hoog en betrouwbaar zilvergehalte. Die naam staat niet in de Bijbel zelf. Opvallend: op die munten stond zelf een afbeelding van een heidense god. Het ging dus niet om het plaatje, maar om het zilver." },
];

const ONTDEK_MATEN = [
    { kop: "Lengte" },
    { item: "<span class=\"naslag-term\">El</span> — ongeveer 45 centimeter: de lengte van de onderarm van een volwassene, van de elleboog tot de vingertoppen. Daar komt de naam vandaan. Omdat niet iedereen even lange armen heeft, was hij niet overal precies gelijk." },
    { item: "<span class=\"naslag-term\">Vadem</span> — de afstand tussen je vingertoppen als je je armen wijd uitspreidt, zo'n 1,85 meter. Zeelieden maten er de diepte van de zee mee. Toen het schip van Paulus bij Malta in de storm zat, peilden ze eerst twintig vadem en even later vijftien: ze kwamen dichter bij de kust (Handelingen 27:28)." },
    { item: "<span class=\"naslag-term\">Stadie</span> — een afstandsmaat van ongeveer 185 meter; de precieze lengte verschilde per plaats. Emmaüs lag zo'n zestig stadiën van Jeruzalem: ruim elf kilometer (Lucas 24:13). Het Griekse woord is stadion, en daar komt ons woord voor het sportveld vandaan: de hardloopbaan in een Grieks stadion was één stadie lang. Ook het woord stadium komt ervan: zo heette de renbaan in het Latijn. Later ging het \"fase\" betekenen, zoals in \"een vroeg stadium\"." },
    { item: "<span class=\"naslag-term\">Sabbatsreis</span> — de afstand die je volgens de Joodse uitleg van de Wet op sabbat mocht lopen: tweeduizend el, ongeveer negenhonderd meter. Lucas gebruikt die maat om te laten zien hoe dicht de Olijfberg bij Jeruzalem lag (Handelingen 1:12)." },
    { item: "<span class=\"naslag-term\">Mijl</span> — de Romeinse mijl was ongeveer 1.500 meter (anderhalve kilometer), oorspronkelijk duizend dubbele passen van een soldaat. Jezus zei: als iemand je dwingt één mijl mee te gaan, ga er dan twee (Matteüs 5:41)." },
    { kop: "Inhoud" },
    { noot: "Hier weten we het minder zeker. Er waren wel vaste maten, want de Wet schrijft eerlijke maten voor (Leviticus 19:35-36). Maar ze waren niet overal precies even groot, en we weten niet altijd hoeveel liter ze waren." },
    { item: "<span class=\"naslag-term\">Vat</span> (Grieks: batos, van het Hebreeuwse bat) — ongeveer 22 liter, zo'n twee volle emmers. Sommige geleerden komen hoger uit." },
    { item: "<span class=\"naslag-term\">Kor</span> — de grootste inhoudsmaat: tien vaten, dus ongeveer 220 liter. In nieuwere Nederlandse bijbels staat op die plaats \"zakken\", in de Statenvertaling \"mudden\". Een kor tarwe woog zo'n 170 kilo: een liter tarwe weegt minder dan een liter water, want tussen de korrels zit lucht. De honderd zakken tarwe uit de gelijkenis van de onrechtvaardige rentmeester waren dus samen zo'n zeventien ton (Lucas 16:7), en als de kor groter was, zoals sommige geleerden denken, nog veel meer." },
    { item: "<span class=\"naslag-term\">Seah</span> — een derde van een vat. Hoeveel liter dat was, weten we niet precies: de schattingen lopen uiteen van zo'n 7 tot 13 liter. Drie seah meel was genoeg om voor een heleboel mensen brood te bakken, zoals in de gelijkenis van het zuurdesem (Matteüs 13:33)." },
    { item: "<span class=\"naslag-term\">Korenmaat</span> — een bak of mand waar ongeveer negen liter graan in kon, ongeveer een emmer vol. Jezus zei dat je een lamp niet ónder de korenmaat zet, maar op een standaard, zodat iedereen het licht ziet (Matteüs 5:15)." },
    { item: "<span class=\"naslag-term\">Choinix</span> — ongeveer een liter graan, zoveel als iemand op een dag nodig had. In Openbaring roept een stem dat een choinix tarwe een denarie kost. Dat is een heel dagloon voor het brood van één dag: zo duur werd het voedsel (Openbaring 6:6)." },
    { item: "<span class=\"naslag-term\">Metreet</span> — een grote inhoudsmaat van ongeveer 39 liter. De stenen watervaten op de bruiloft in Kana hielden er elk twee of drie van — dus zo'n 80 tot 120 liter per vat (Johannes 2:6)." },
    { kop: "Gewicht" },
    { item: "<span class=\"naslag-term\">Pond (litra)</span> — ongeveer 327 gram. Maria zalfde Jezus' voeten met een pond kostbare nardusolie (Johannes 12:3). Nikodemus bracht voor de begrafenis van Jezus zo'n honderd pond mirre en aloë mee: ruim dertig kilo (Johannes 19:39). Let op: dit pond is een gewicht, en iets anders dan het pond bij Geld (de mina)." },
];

const ONTDEK_TIJD = [
    { kop: "Tijd" },
    { item: "<span class=\"naslag-term\">Uren</span> — de tijdsaanduidingen in de Bijbel werken anders dan onze moderne klok. In de tijd van Jezus telde men de uren van de dag vanaf zonsopgang, ongeveer om 6.00 uur. De tijd tot zonsondergang werd in twaalf uren verdeeld. Een nieuwe dag begint bij de Joden al bij zonsondergang; daarom begint de sabbat op vrijdagavond. De tabel laat zien rond welk tijdstip op onze klok elk Bijbels uur ongeveer uitkomt." },
    { tabel: { koppen: ["Bijbels uur", "Onze tijd (ongeveer)"], rijen: [["1e uur", "07.00"], ["2e uur", "08.00"], ["3e uur", "09.00"], ["4e uur", "10.00"], ["5e uur", "11.00"], ["6e uur", "12.00"], ["7e uur", "13.00"], ["8e uur", "14.00"], ["9e uur", "15.00"], ["10e uur", "16.00"], ["11e uur", "17.00"], ["12e uur", "18.00 (zonsondergang)"]] } },
    { noot: "Goed om te weten: de uren werden vanaf zonsopgang geteld. Tel je bij 6.00 uur het nummer van het uur op, dan kom je op de tijd in de tabel; zo valt het eerste uur rond 7.00 uur." },
    { noot: "Preciezer gezegd: het eerste uur liep ongeveer van 6.00 tot 7.00 uur, en in de tabel staat steeds het einde van het uur. Zo komt het derde uur rond 9.00 uur uit, zoals je het vaak leest. Het zijn benaderingen, want hoe lang een uur duurde, verschilde per seizoen (zie hieronder)." },
    { item: "<span class=\"naslag-term\">Bekende voorbeelden</span>" },
    { item: "<span class=\"naslag-term\">Het derde uur</span> → ongeveer 9.00 uur. Bij Pinksteren zei Petrus: \"Het is pas het derde uur van de dag\" (Handelingen 2:15)." },
    { item: "<span class=\"naslag-term\">Het zesde uur</span> → ongeveer 12.00 uur. Rond het middaguur sprak Jezus bij de put met de Samaritaanse vrouw (Johannes 4:6)." },
    { item: "<span class=\"naslag-term\">Het negende uur</span> → ongeveer 15.00 uur. Rond dit uur stierf Jezus aan het kruis (Matteüs 27:46-50). Het was ook een vast uur van gebed: Petrus en Johannes gingen toen naar de tempel (Handelingen 3:1)." },
    { item: "<span class=\"naslag-term\">Zomer en winter: niet elk uur even lang</span>" },
    { item: "Er zit behoorlijk wat verschil tussen zomer en winter. Israël ligt ongeveer op dezelfde breedtegraad als Zuid-Spanje en Noord-Afrika. Daardoor zijn de verschillen kleiner dan in Nederland, maar nog steeds duidelijk merkbaar. Voor Jeruzalem gelden ongeveer deze tijden, volgens de klok van nu. Let op: van eind maart tot eind oktober staat die klok een uur vooruit (zomertijd); in de tijd van Jezus bestond zo'n klok natuurlijk nog niet." },
    { tabel: { koppen: ["Periode", "Zonsopgang", "Zonsondergang"], rijen: [["Winter (± 21 dec)", "± 06.35", "± 16.40"], ["Lente (± 21 mrt)", "± 05.45", "± 17.55"], ["Zomer (± 21 jun, zomertijd)", "± 05.30", "± 19.45"], ["Herfst (± 21 sep, zomertijd)", "± 06.25", "± 18.35"]] } },
    { item: "De daglengte varieert dus van ongeveer 10 uur in de winter tot ruim 14 uur in de zomer. En omdat men die daglengte altijd in twaalf gelijke delen verdeelde, duurde één \"uur\" in de winter ongeveer 50 minuten en in de zomer ongeveer 70 minuten. Daarom viel bijvoorbeeld het \"negende uur\" niet altijd precies op 15.00 uur volgens onze klok, maar ergens midden tot laat in de middag." },
    { item: "<span class=\"naslag-term\">Voorbeeld: het negende uur</span>" },
    { tabel: { koppen: ["", "Winter (dag ± 10 uur)", "Zomer (dag ± 14 uur)"], rijen: [["Zonsopgang", "06.35", "05.30 (zomertijd)"], ["Eén Bijbels uur", "± 50 min", "± 70 min"], ["Negende uur", "± 14.05", "± 16.00 (zonder zomertijd ± 15.00)"]] } },
    { item: "<span class=\"naslag-term\">Nachtwaak</span> — in de tijd van Jezus verdeelden de Romeinen de nacht in vier \"wachten\" van ongeveer drie uur, samen van zes uur 's avonds tot zes uur 's ochtends. Wachters losten elkaar per wacht af — vandaar de naam. In de zomer waren de nachten korter, en dus ook de wachten; in de winter waren ze langer." },
    { tabel: { koppen: ["Nachtwaak", "Tijd"], rijen: [["1e", "18.00 – 21.00 uur"], ["2e", "21.00 – 24.00 uur"], ["3e", "24.00 – 3.00 uur"], ["4e", "3.00 – 6.00 uur"]] } },
    { item: "De vierde nachtwaak is op het einde van de nacht, vlak voor zonsopgang. Toen Jezus over het water naar de leerlingen liep, was het de vierde nachtwaak (Matteüs 14:25): het was dus in het laatste deel van de nacht, ergens tussen ongeveer 3.00 uur en zonsopgang. In het Oude Testament kende men er nog maar drie, van zo'n vier uur." },
];

// --- Verborgen patronen: de drie artikelen ----------------------------------
// De id's zijn ongewijzigd overgenomen: verborgenSchatVragen verwijst ernaar
// via catecheseId, en die pool blijft ongemoeid.
const ONTDEK_PATRONEN = [
    {
        id: "verborgen-getallen-153",
        naam: "De 153 vissen",
        type: "artikel",
        inhoud: [
            { item: "Na Zijn opstanding liet Jezus Zich aan Zijn leerlingen zien bij het meer. Ze hadden de hele nacht gevist en niets gevangen. Op Jezus' woord gooiden ze het net nóg een keer uit — en nu zat het zó vol dat ze het niet meer in de boot konden trekken. Petrus sleepte het daarna aan land. Toen ze de vissen telden, waren het er precies honderddrieënvijftig. En het mooie: hoe vol het net ook zat, het scheurde niet (Johannes 21)." },
            { item: "Waarom zou Johannes zo'n precies getal opschrijven? Johannes is namelijk een schrijver die van verborgen lagen houdt: in zijn evangelie zit vaak een diepere betekenis onder de oppervlakte. En bij dit getal hebben uitleggers door de eeuwen heen iets bijzonders gezien." },
            { item: "De kerkvader Hiëronymus schrijft, rond het jaar 410, dat kenners van vissen 153 soorten onderscheidden; hij noemt daarbij de Griekse dichter Oppianus. In het net zat dus van élke soort een vis. Het beeld werd dan: het net van het evangelie haalt mensen binnen uit élk volk, uit de hele wereld. De blijde boodschap is niet voor één groep, maar voor iedereen. In het boek van Oppianus dat wij nog hebben, staat dat getal trouwens niet: hij schrijft juist dat niemand alle vissen in de zee kan tellen." },
            { item: "En dat het net niet scheurde? Ook daarin zagen uitleggers een boodschap. Augustinus zag in dat ene, hele net de eenheid van Gods volk: daarin is plaats voor iedereen." },
            { item: "Sommige uitleggers, zoals Augustinus, keken naar het getal zelf. 153 is namelijk de optelsom van alle getallen van 1 tot en met 17 (1 + 2 + 3 + … + 17 = 153). En 17, zeiden zij, is 10 + 7: de tien geboden plus de zeven gaven van Gods Geest. Zo werd 153 voor Augustinus een beeld van álle mensen die bij God horen: door Zijn genade en met de hulp van de Heilige Geest leren ze leven volgens Zijn geboden." },
            { item: "Belangrijk om te weten: Johannes legt zelf niet uit waarom hij dit getal noemt. Misschien was het gewoon het precieze aantal dat de leerlingen telden, en dat een ooggetuige nooit meer vergat. Uitleggers zoals Hiëronymus en Augustinus zagen er later een diepere betekenis in. Die uitleg laat prachtig zien hoe gelovigen in zo'n klein detail een grote boodschap ontdekten: het goede nieuws van Jezus is bestemd voor de hele wereld." },
        ]
    },
    {
        id: "verborgen-patronen-paulus-brieven",
        naam: "De verborgen schat in de brieven van Paulus",
        type: "artikel",
        inhoud: [
            { item: "Heb je je weleens afgevraagd waarom de brieven van Paulus in de Bijbel in deze volgorde staan? Het is niet de volgorde waarin hij ze schreef. De brieven zijn ongeveer gerangschikt op lengte: de langste (de brief aan de Romeinen) staat vooraan, en zo wordt het steeds korter, tot het kleine briefje aan Filemon achteraan. Eerst komen de brieven aan gemeenten, daarna de brieven aan personen." },
            { item: "Maar er gebeurt iets moois als je de brieven anders leest — niet op lengte, maar op tijd: op de volgorde waarin ze volgens de oude overlevering geschreven zijn, van Paulus' eerste jaren als apostel tot vlak voor zijn dood. Dan ontdek je een patroon dat je anders nooit zou zien. Een soort verborgen schat." },
            { item: "In de eerste brief aan de Korintiërs (rond het jaar 54) schrijft Paulus: \"…ik ben de minste van de apostelen\" (1 Korintiërs 15:9). Dat is al nederig. Hij vond zichzelf die naam eigenlijk niet waard, omdat hij vroeger de christenen had vervolgd." },
            { item: "Jaren later, als hij gevangenzit in Rome, schrijft hij in de brief aan de Efeziërs (rond het jaar 60) dat hij de allerminste is van alle gelovigen (Efeziërs 3:8). Nu is hij niet meer de minste van de apostelen, maar de minste van alle gelovigen. De groep is veel groter geworden, en Paulus zet zichzelf onderaan." },
            { item: "En helemaal aan het einde van zijn leven, in de eerste brief aan Timoteüs (rond het jaar 64), schrijft hij dat Christus Jezus in de wereld is gekomen om zondaars te redden, \"en de eerste van hen ben ik\" (1 Timoteüs 1:15). Daarmee bedoelt hij: de grootste zondaar. Niet meer de minste apostel, niet meer de minste gelovige, maar de grootste van alle zondaars." },
            { item: "Zie je het patroon? Hoe ouder Paulus werd en hoe dichter hij bij God leefde, hoe kleiner hij zichzelf maakte. Dat lijkt misschien gek — je zou denken dat iemand die zoveel voor God deed juist trotser zou worden. Maar bij Paulus is het andersom. Hoe meer hij Gods liefde leerde kennen, hoe duidelijker hij zag hoe groot die genade voor hém was." },
            { item: "En let op iets belangrijks: Paulus bleef gewoon apostel. Hij heeft die taak nooit weggegooid. Hij hield twee dingen tegelijk vast: hij was apostel van Jezus Christus, én hij noemde zichzelf de grootste zondaar. Dat spreekt elkaar niet tegen. Je mag weten wie je in God bent, en tegelijk klein blijven voor Hem." },
            { item: "Paulus zegt dit nergens hardop. Hij schrijft niet: \"let op, ik word steeds nederiger.\" Je ontdekt het pas als je zijn brieven naast elkaar legt op volgorde van tijd. Daarom is het echt een verborgen schat: hij ligt verstopt in de volgorde, en je vindt hem alleen als je goed zoekt." },
            { item: "Eén ding om eerlijk bij te zeggen: de jaartallen hierboven zijn ongeveer — geleerden weten niet op de dag nauwkeurig wanneer Paulus elke brief schreef. En dat Paulus \"steeds nederiger\" werd, is iets wat wij ontdekken als we de brieven op tijd ordenen; het is een prachtige ontdekking, geen regel die zo in de Bijbel staat. Maar de drie teksten zijn er echt, en volgens de overlevering zijn ze in deze volgorde geschreven. Dat maakt het zo bijzonder." },
            { item: "Word jij van binnen groter of kleiner naarmate je meer leert? Paulus laat zien dat echt dichtbij God komen je juist nederig maakt — niet omdat je niks waard bent, maar omdat je steeds beter ziet hoe groot Gods liefde is." },
        ]
    },
    {
        id: "verborgen-patronen-sandwich",
        naam: "De sandwich-techniek van Marcus",
        type: "artikel",
        inhoud: [
            { item: "Marcus blijkt een knappe verteller. Hij begint een verhaal, schuift er een tweede verhaal tussen, en pakt dan de draad van het eerste weer op — net als twee boterhammen met beleg ertussen. Geleerden noemen dit de sandwich-techniek (met een moeilijk woord: intercalatie)." },
            { item: "Het mooiste inzicht: de nadruk ligt meestal op het verhaal ín het midden — net als bij een echte sandwich is het beleg waar het om draait. Dat binnenste verhaal is vaak de sleutel tot de betekenis, en het verhaal eromheen, dat in tweeën is geknipt, helpt je dat te begrijpen." },
            { item: "Bij Jaïrus en de zieke vrouw (Marcus 5) staat zo het geloof van de vrouw in het midden. Direct daarna hoort Jaïrus dat zijn dochtertje gestorven is, en zegt Jezus tegen hem dat hij niet bang moet zijn, maar moet blijven geloven (Marcus 5:36). En met een knipoog: het getal twaalf komt in beide verhalen terug — de vrouw is twaalf jaar ziek, het meisje twaalf jaar oud. Een ander bekend voorbeeld is de tempelreiniging, ingeklemd tussen de vervloeking en het verdorren van een vijgenboom (Marcus 11)." },
            { item: "Zo blijkt dat Marcus zijn evangelie zorgvuldig heeft opgebouwd — niet als losse verhalen, maar als één doordacht geheel. Kun jij nog een sandwich vinden als je Marcus leest?" },
        ]
    },
];

// --- Verborgen Schat (op slot) ----------------------------------------------
// Achtergrond bij de Verborgen Schat-vragen (verborgenSchatVragen in
// script.js). Een vraag opent haar artikel via catecheseId, met de knop
// "Lees meer in Ontdekken".
// - Met een vraag: het huis waar Petrus aanklopte, het getal zeven, een tijd,
//   tijden en een halve tijd, de vier levende wezens, het nieuwe Jeruzalem,
//   het oog van de naald en de Essenen (twee vragen).
// - De vragen over de sandwich, de 153 vissen en Paulus verwijzen rechtstreeks
//   naar Verborgen patronen; de drie verwijstNaar-regels hieronder zetten die
//   artikelen ook in deze lijst.
// - Zonder vraag: apocalyps, Alfa en Omega, het Lam, het slot van de Bijbel,
//   de boom des levens en de zeven gemeenten.
const ONTDEK_SCHAT = [
    { id: "het-huis-waar-petrus-aanklopte", naam: "Het huis waar Petrus aanklopte", type: "artikel", inhoud: [ { item: "Koning Herodes Agrippa had Petrus gevangengezet, en de gemeente bad vurig voor hem. Midden in de nacht maakte een engel Petrus wakker. De kettingen vielen van zijn handen, en de poort van de gevangenis ging vanzelf open. Petrus wist meteen waar hij heen moest: naar het huis van Maria, de moeder van Johannes Marcus. Daar waren veel gelovigen bij elkaar om te bidden. Het meisje Rhode herkende zijn stem bij de poort en was zo blij dat ze vergat open te doen. Ze rende naar binnen om het te vertellen, maar niemand geloofde haar, terwijl Petrus buiten maar bleef kloppen (Handelingen 12:1-17)." }, { item: "Wie was die Johannes Marcus? Hij ging later mee op reis met Paulus en met zijn neef Barnabas (Handelingen 12:25; Kolossenzen 4:10). Volgens de overlevering is hij de schrijver van het evangelie van Marcus. Al in het begin van de tweede eeuw schreef Papias dat Marcus in zijn evangelie opschreef wat Petrus vertelde. En Petrus noemt in een brief \"Marcus, mijn zoon\" (1 Petrus 5:13). Zo bleven deze twee hun hele leven met elkaar verbonden." } ] },
    { id: "wat-betekent-apocalyps-eigenlijk", naam: "Wat betekent \"apocalyps\" eigenlijk?", type: "artikel", inhoud: [ { item: "Veel mensen denken bij \"apocalyps\" meteen aan het einde van de wereld, aan rampen en ondergang. Maar het Griekse woord <em>apokalypsis</em> betekent iets heel anders: \"onthulling\" of \"openbaring\" — zoals wanneer je een sluier wegtrekt en ziet wat eerst verborgen was. Daarom heet het laatste Bijbelboek in het Nederlands ook \"Openbaring\". Het wil dus niet in de eerste plaats angst aanjagen, maar iets láten zien: dat God trouw blijft en uiteindelijk overwint. En dat is precies waarom dit zo goed bij de Verborgen Schat past: een verborgen schat onthullen is letterlijk wat een apocalyps doet." } ] },
    { id: "waarom-noemt-jezus-zichzelf-de-alfa-en-d", naam: "Waarom noemt Jezus Zichzelf \"de Alfa en de Omega\"?", type: "artikel", inhoud: [ { item: "Alfa is de eerste letter van het Griekse alfabet, omega de laatste — een beetje zoals onze A en Z. In Openbaring zegt God dit over Zichzelf (Openbaring 1:8), en aan het slot zegt Jezus precies hetzelfde (Openbaring 22:13). Wat God over Zichzelf zegt, zegt Jezus dus ook over Zichzelf. Door Zichzelf zo te noemen zegt Jezus: Ik ben er vanaf het allereerste begin én tot aan het einde van alles. Er is geen moment dat buiten Hem valt; Hij staat aan het begin van het verhaal én aan het slot. Zo zegt Hij in twee letters iets enorms over wie Hij is." } ] },
    { id: "wie-wordt-in-openbaring-het-lam-genoemd", naam: "Wie wordt in Openbaring \"het Lam\" genoemd, en waarom juist een lam?", type: "artikel", inhoud: [ { item: "Met \"het Lam\" wordt steeds Jezus bedoeld. Een lam is een kwetsbaar, zachtmoedig dier, en het werd vroeger gebruikt als offerdier — het beeld wijst dus naar Jezus die Zichzelf opofferde. Het verrassende is dat juist dit geofferde Lam in Openbaring de grote overwinnaar is. Niet de sterkste of de hardste wint, maar het Lam dat Zichzelf gaf. Die omkering — kwetsbaarheid die overwint — is een van de diepste lagen van het boek." } ] },
    { id: "waar-staat-het-getal-zeven-symbolisch-vo", naam: "Waar staat het getal zeven symbolisch voor?", type: "artikel", inhoud: [ { item: "In Openbaring kom je zeven overal tegen: zeven gemeenten, zeven zegels, zeven bazuinen, zeven schalen. Dat is geen toeval. In de Bijbel staat zeven voor volheid, voor \"helemaal compleet\" — denk aan de zeven dagen waarin de schepping af was. Het gaat dus niet alleen om tellen, maar ook om volledigheid. Wie dat doorheeft, leest Openbaring anders: het wil zeggen dat Gods plan helemaal compleet wordt, tot in alle hoeken." } ] },
    { id: "hoe-eindigt-de-bijbel-in-openbaring", naam: "Hoe eindigt de Bijbel in Openbaring?", type: "artikel", inhoud: [ { item: "Niet met ondergang, maar met hoop. In de laatste hoofdstukken komt er een nieuwe hemel en een nieuwe aarde, waar God zelf bij de mensen woont en waar geen tranen, dood of pijn meer zijn. En er gebeurt iets moois: de levensboom uit het paradijs, helemaal aan het begin van de Bijbel, keert terug. Zo komt het hele verhaal rond — het paradijs dat in Genesis verloren ging, wordt aan het einde hersteld. De Bijbel sluit zich als een grote cirkel." } ] },
    { id: "wat-betekent-een-tijd-tijden-en-een-halv", naam: "Wat betekent \"een tijd, tijden en een halve tijd\"?", type: "artikel", inhoud: [ { item: "Het klinkt cryptisch, maar je kunt het gewoon uitrekenen: een \"tijd\" is een jaar, \"tijden\" is twee jaar, en een \"halve tijd\" een half jaar — samen drieënhalf jaar. De Bijbel noemt diezelfde periode elders met andere woorden: 42 maanden, of 1260 dagen. En de uitdrukking dook eeuwen eerder al op in het boek Daniël — Openbaring pakt dat beeld bewust weer op." } ] },
    { id: "waar-komen-de-vier-levende-wezens-vandaa", naam: "Waar komen de vier levende wezens vandaan?", type: "artikel", inhoud: [ { item: "De vier wezens rond Gods troon — een leeuw, een stier, een mens en een arend — lijken op die uit een eeuwenoud visioen van de profeet Ezechiël. Bij Ezechiël had elk wezen vier gezichten; bij Johannes heeft elk wezen er één. Het bijzondere: deze vier werden later de symbolen van de vier evangelisten. De leeuw hoort bij Marcus, de stier bij Lucas, de mens bij Matteüs en de arend bij Johannes. Precies de vier die je in dit spel als trofeeën kunt verdienen!" } ] },
    { id: "de-boom-des-levens-begin-en-einde", naam: "De boom des levens — begin en einde", type: "artikel", inhoud: [ { item: "De Bijbel begint en eindigt bij dezelfde boom. In het paradijs (Genesis) staat de boom des levens, en helemaal aan het eind, in het nieuwe Jeruzalem (Openbaring), staat hij er weer — met bladeren tot genezing van de volken. Tussen die twee bomen in speelt het hele verhaal van de Bijbel zich af. Let op: in het paradijs stonden twee bijzondere bomen; alleen de boom des levens komt aan het eind terug, niet de boom van kennis van goed en kwaad." } ] },
    { id: "de-zeven-gemeenten", naam: "De zeven gemeenten", type: "artikel", inhoud: [ { item: "Openbaring begint als een brief aan zeven echte gemeenten in Klein-Azië (het huidige Turkije): Efeze, Smyrna, Pergamum, Tyatira, Sardes, Filadelfia en Laodicea. Het getal zeven is geen toeval — het staat in de Bijbel voor volheid. Daarom zien veel uitleggers in deze zeven gemeenten ook een beeld van de hele kerk: wat Johannes hun schrijft, geldt ook voor alle christenen." } ] },
    { id: "het-nieuwe-jeruzalem", naam: "Het nieuwe Jeruzalem", type: "artikel", inhoud: [ { item: "Aan het slot van Openbaring daalt een schitterende stad uit de hemel neer: het nieuwe Jeruzalem. Het mooiste is niet het goud of de edelstenen, maar wat erbij gezegd wordt: God woont nu voorgoed bij de mensen, en Hij wist alle tranen weg. Geen dood, geen verdriet en geen pijn meer. Daar loopt het hele verhaal van de Bijbel op uit." } ] },
    // Eén canonieke versie: het artikel in Verborgen patronen.
    { id: "de-sandwich-techniek-van-marcus", naam: "De sandwich-techniek van Marcus", verwijstNaar: "verborgen-patronen-sandwich" },

    // Het artikel bestaat al in Verborgen patronen.
    { id: "de-153-vissen", naam: "De 153 vissen", verwijstNaar: "verborgen-getallen-153" },
    { id: "de-brieven-van-paulus", naam: "De volgorde van de brieven van Paulus", verwijstNaar: "verborgen-patronen-paulus-brieven" },

    // Het poortje-verhaal bij Marcus 10:25-27.
    { id: "het-oog-van-de-naald", naam: "Waarom \"het oog van de naald\" geen poortje was", type: "artikel",
      inhoud: [
          { item: "Je hoort het vaak: het oog van de naald zou een laag poortje in de muur van Jeruzalem zijn geweest, waar een kameel alleen doorheen kon als hij eerst alle bagage aflegde. Een mooi beeld — je moet je spullen loslaten om erdoor te komen." },
          { item: "Toch klopt er iets niet. Als je de oudste christelijke uitleggers erop naslaat, mensen als Origenes, Chrysostomus en Augustinus, dan bespreken die deze tekst uitgebreid, maar geen van hen noemt een poort. Het verhaal duikt pas veel later op: de oudste vermelding die we kennen is een korte aantekening uit de middeleeuwen, ruim duizend jaar na Jezus." },
          { item: "Wat Jezus juist bedoelde, is dat het beeld ónmogelijk is. Een enorme kameel door een piepklein naaldgaatje: dat kán niet. En dat is precies de bedoeling. De leerlingen schrikken en vragen: wie kan er dan nog gered worden? Jezus antwoordt: bij mensen is dit onmogelijk, maar bij God is alles mogelijk." }
      ] },
    // Vragen over de Dode Zeerollen en de Essenen.
    { id: "was-johannes-de-doper-een-essener", naam: "Was Johannes de Doper een Essener?", type: "artikel",
      inhoud: [
          { item: "Volgens het verhaal van de vinders zocht in 1947 een herdersjongen in de woestijn bij de Dode Zee naar een verdwaalde geit. Hij gooide een steen in een grot en hoorde iets breken. In de grot stonden kruiken, en daarin zaten oeroude boekrollen. Later werden in elf grotten in de buurt nog veel meer rollen en stukjes gevonden, samen zo'n negenhonderd geschriften, de meeste alleen in stukjes. Ze worden de Dode Zeerollen genoemd." },
          { item: "Het is een van de belangrijkste vondsten ooit. Tussen de rollen zitten stukken van bijna alle boeken van het Oude Testament. Eén rol bevat het hele boek Jesaja. Hij is ruim zeven meter lang en ongeveer duizend jaar ouder dan de oudste Hebreeuwse Bijbel die men tot dan toe kende. En wat bleek: de tekst is grotendeels gelijk. De meeste verschillen gaan over spelling; soms is een woord of een zinnetje anders. De Bijbel is al die eeuwen dus heel zorgvuldig overgeschreven." },
          { kop: "Wie waren de Essenen?" },
          { item: "De meeste geleerden denken dat de rollen hoorden bij een Joodse groep die de Essenen heette, al zijn niet alle onderzoekers het daarmee eens. Het Nieuwe Testament noemt hen nergens, maar schrijvers uit die tijd, zoals de Joodse geschiedschrijver Josefus, vertellen veel over hen. De Essenen leefden heel streng. Ze deelden al hun bezit, droegen witte kleren, aten samen en namen elke dag een bad om rein te zijn voor God. Een groep van hen woonde afgezonderd in de woestijn bij de Dode Zee, dicht bij de plek waar de rollen lagen." },
          { kop: "En Johannes de Doper?" },
          { item: "Was Johannes de Doper een Essener? Dat weten we niet. De Bijbel zegt er niets over, en geen enkele oude schrijver ook. Toch zijn er opvallende overeenkomsten. Johannes leefde in dezelfde woestijn, vlak bij de Jordaan (Lucas 1:80). De groep bij de Dode Zee legde in haar regelboek uit waarom ze de woestijn in trok, met een tekst uit Jesaja: bereid in de woestijn de weg van de Heer. Precies die tekst gebruikte Johannes voor zichzelf (Johannes 1:23). Bij allebei speelde water een grote rol. En Johannes at sprinkhanen, terwijl in een van de rollen een regel staat over hoe je sprinkhanen moest klaarmaken." },
          { item: "Er is ook een groot verschil. De groep bij de Dode Zee trok zich terug en liet nieuwe leden pas na een lange proeftijd toe. Johannes zocht juist iedereen op: tollenaars, soldaten, gewone mensen. Ook zijn doop was anders: geen dagelijks bad, maar een doop als teken dat je je leven wilde omkeren (Lucas 3:3, 10-14)." },
          { noot: "Of Johannes ooit bij de Essenen hoorde, blijft dus een raadsel. Maar dankzij de rollen weten we veel beter in wat voor wereld Johannes en Jezus leefden." }
      ] },
];

// --- Waar gebeurde het: kaart 1, het land in de tijd van Jezus --------------
// Eén kaart = afbeelding + titel + plaatsen, met optioneel een regel onder de
// titel (uitleg) en een kleine grijze regel onder de kaart (voetnoot).
// Optioneel kopTelefoon: waar titel en uitleg op telefoonformaat staan,
// "rechts" (rechtsboven, standaard) of "links" (linksboven, onder Terug).
// Per plaats:
//   naam    zoals hij op de kaart staat; "\n" in de naam geeft op de kaart
//           een nieuwe regel (in het venstertje en het afstelpaneel een spatie)
//   soort   "streek" | "stad" | "water" | "berg" — bepaalt de weergave
//   x, y    positie in procenten van de breedte en de hoogte van de kaart:
//           bij een stad en een berg het punt zelf, bij een streek en water
//           het midden van de naam
//   tekst   optioneel; is hij gevuld, dan is de naam aanklikbaar en opent een
//           venstertje met naam en tekst. Leeg = niet aanklikbaar.
//   bijbelplaats  optioneel; klein en cursief onder de tekst in het
//           venstertje. Leeg = niet tonen.
//   woordenboek  optioneel; de term van een lemma in ONTDEK_WOORDENBOEK
//           (precies zoals daar geschreven). Gevuld = onder de bijbelplaats
//           een link "Lees meer in het woordenboek", die het lemma opent;
//           Terug brengt weer bij de kaart.
//   merk    optioneel, alleen bij water: true = een klein blauw rondje op x/y,
//           met de naam ernaast zoals bij een stad (x/y is dan het punt
//           zelf). Zonder merk staat de naam van het water midden op x/y.
//   kant    optioneel, bij stad, berg en water met merk: waar de naam staat
//           ten opzichte van het rondje of driehoekje: "rechts" (standaard),
//           "links", "boven" of "onder". Het merkje zelf blijft op x/y.
//   naarKaart  optioneel; { id, tekst }: id van een andere kaart (een
//           onderwerp in "Waar gebeurde het"). Gevuld = onder de bijbelplaats
//           een link met die tekst, die de andere kaart opent; Terug op die
//           kaart brengt weer hier.
//   tekstVan  optioneel; id van een andere kaart. Tekst, bijbelplaats en
//           woordenboek komen dan van de plaats met precies dezelfde naam op
//           die kaart, zodat ze maar op één plek staan. (naarKaart gaat niet
//           mee.)
// Startwaarden uit kladblok/geografie/kaarten/onderleggers/overzicht-posities.csv
// (soort "onzeker" staat hier als "stad"). Fijn afstellen met ?afstel=aan.
// Betanië staat bewust niet op deze overzichtskaart: te dicht bij Jeruzalem;
// hij komt op de detailkaart van Judea.
const ONTDEK_KAART_LAND = {
    // ?v=1: dit getal gaat omhoog als de kaart onder dezelfde bestandsnaam
    // wordt vervangen, anders blijven bezoekers de oude uit hun browsercache
    // zien.
    afbeelding: "images/kaarten/kaart1-overzicht.webp?v=1",
    breedte: 1672,
    hoogte: 941,
    titel: "Het land in de tijd van Jezus",
    uitleg: "Tik op een naam om meer te ontdekken.",
    voetnoot: "De grenzen van de streken zijn bij benadering getekend.",
    plaatsen: [
        // streken
        { naam: "Galilea",               soort: "streek", x: 48.8,  y: 17.5,  tekst: "Het groene noorden, met heuvels, akkers en het meer. Hier groeide Jezus op, en hier deed Hij veel van wat de evangeliën vertellen. Hij gaf er onderwijs, genas zieken en riep aan het meer Zijn eerste leerlingen om Hem te volgen: de vissers Petrus, Andreas, Jakobus en Johannes.", bijbelplaats: "Matteüs 4:12-25 · Marcus 1:16-20", naarKaart: { id: "kaart-galilea", tekst: "Bekijk de kaart van Galilea" } },
        { naam: "Samaria",               soort: "streek", x: 45.5,  y: 44.0,  tekst: "Het heuvelland tussen Galilea en Judea, met akkers en olijfbomen. De Samaritanen geloofden net als de Joden in de God van Abraham, maar ze waren het oneens over waar je God moest aanbidden: in Jeruzalem of op hun eigen berg, de Gerizim. Door dat verschil en door een lange, moeilijke geschiedenis waren er vaak spanningen tussen Joden en Samaritanen. Toch vertelde Jezus juist over een Samaritaan die een ander helpt.", bijbelplaats: "Johannes 4:9, 20 · Lucas 10:30-37" },
        { naam: "Judea",                 soort: "streek", x: 37.3,  y: 71.0,  tekst: "Het zuiden, met Jeruzalem en Betlehem. In het westen liggen heuvels met olijfgaarden, in het oosten een kale woestijn die afloopt naar de Dode Zee. In die woestijn trad Johannes de Doper op.", bijbelplaats: "Matteüs 3:1" },
        { naam: "Idumea",                soort: "streek", x: 42.2,  y: 84.9,  tekst: "Het droge land ten zuiden van Judea. De naam Idumea komt van Edom, het volk dat afstamde van Esau, de broer van Jakob. Ook koning Herodes de Grote kwam uit een Idumese familie. Toen Jezus bekend werd, kwamen er zelfs uit Idumea mensen naar Hem toe.", bijbelplaats: "Marcus 3:8 · Genesis 36:1" },
        { naam: "Perea",                 soort: "streek", x: 57.0,  y: 72.0,  tekst: "Het land aan de oostkant van de Jordaan. Net als Galilea werd Perea geregeerd door Herodes Antipas. Ook aan deze kant van de rivier doopte Johannes, en Jezus trok hier rond en gaf er onderwijs.", bijbelplaats: "Johannes 1:28; 10:40 · Marcus 10:1" },
        { naam: "Dekapolis",             soort: "streek", x: 61.2,  y: 37.25, tekst: "Dekapolis is Grieks voor \"tien steden\": zo heette een groep Griekse steden in deze streek. Na de veroveringen van Alexander de Grote waren hier Grieken komen wonen, die steden bouwden zoals in Griekenland. Hier woonden veel niet-Joden, en er werden ook varkens gehouden, dieren die Joden volgens hun voedselwetten niet aten. Hier genas Jezus een man, die daarna in de hele Dekapolis vertelde wat Jezus voor hem gedaan had.", bijbelplaats: "Marcus 5:1-20; 7:31", woordenboek: "Dekapolis" },
        { naam: "Fenicië",               soort: "streek", x: 36.0,  y: 31.0,  tekst: "Een smalle kuststrook in het noorden, met de havensteden Tyrus en Sidon. De Feniciërs waren beroemde zeevaarders en handelaars. Jezus kwam ook in deze streek, en genas daar de dochter van een vrouw die geen Joodse was.", bijbelplaats: "Marcus 7:24-30" },
        { naam: "gebied van\nFilippus",  soort: "streek", x: 64.3,  y: 18.0,  tekst: "Dit gebied rond de Hermon werd geregeerd door Filippus, een zoon van koning Herodes de Grote. Let op: dit is een andere Filippus dan de apostel! Hij bouwde de stad Caesarea Filippi uit: Caesarea naar de keizer, Filippi naar hemzelf.", bijbelplaats: "Lucas 3:1 · Josephus, Joodse oudheden 18.28" },
        // steden
        { naam: "Jeruzalem",             soort: "stad",   x: 47.85, y: 67.53, tekst: "De belangrijkste stad van het land, met de tempel. Voor de grote feesten kwamen Joden van overal hiernaartoe, en ook Jezus ging er met Zijn ouders heen toen Hij twaalf was. Net buiten de stad stierf Jezus aan het kruis en stond Hij op uit de dood. Met Pinksteren kwam hier de Heilige Geest over de leerlingen, en begonnen zij overal over Jezus te vertellen.", bijbelplaats: "Lucas 2:41-42; 23:33; 24:1-6 · Johannes 19:20 · Handelingen 2:1-4, 14" },
        { naam: "Betlehem",              soort: "stad",   x: 47.33, y: 70.43, kant: "onder", tekst: "De stad van koning David. Hier werd Jezus geboren, zoals de profeet Micha al had gezegd. De naam betekent \"broodhuis\", en Jezus noemde Zichzelf later het brood van het leven.", bijbelplaats: "Lucas 2:4-7 · Matteüs 2:5-6 · Micha 5:1 · Johannes 6:35" },
        { naam: "Jericho",               soort: "stad",   x: 51.68, y: 64.31, tekst: "De palmenstad, vlak bij de Jordaan en de Dode Zee, en een van de oudste steden ter wereld. Hier klom de tollenaar Zacheüs in een boom om Jezus te kunnen zien, en bij Jericho genas Jezus de blinde Bartimeüs.", bijbelplaats: "Deuteronomium 34:3 · Lucas 19:1-10 · Marcus 10:46-52" },
        { naam: "Nazaret",               soort: "stad",   x: 49.07, y: 31.37, kant: "links", tekst: "Een klein dorp in de heuvels van Galilea. Hier kreeg Maria bezoek van de engel Gabriël, en hier groeide Jezus op. Toen Natanaël hoorde dat Jezus uit Nazaret kwam, vroeg hij verbaasd: kan er uit Nazaret iets goeds komen?", bijbelplaats: "Lucas 1:26-28; 2:51 · Johannes 1:46" },
        { naam: "Kafarnaüm",             soort: "stad",   x: 54.2,  y: 24.31, kant: "links", tekst: "Een vissersplaats aan het meer van Galilea. Toen Jezus begon te preken, ging Hij hier wonen, en Matteüs noemt het zelfs Zijn eigen stad. Hier stond het huis van Petrus, en hier genas Jezus veel zieken.", bijbelplaats: "Matteüs 4:13; 9:1 · Marcus 1:29-34" },
        { naam: "Caesarea",              soort: "stad",   x: 41.42, y: 39.22, tekst: "Een grote havenstad die koning Herodes de Grote liet bouwen. In de tijd van Jezus woonde hier Pontius Pilatus, de Romeinse bestuurder van Judea, Samaria en Idumea. Archeologen vonden hier zelfs een steen met zijn naam erin. Hier liet de Romeinse officier Cornelius zich dopen, als een van de eerste niet-Joden. Later zat Paulus hier twee jaar gevangen en verdedigde hij zich voor de bestuurders Felix en Festus.", bijbelplaats: "Handelingen 10:1, 44-48; 23:33-35; 24:27; 25:1-12 · Pilatussteen, Caesarea" },
        { naam: "Caesarea Filippi",      soort: "stad",   x: 56.42, y: 9.84,  tekst: "Een stad aan de voet van de Hermon, bij een van de bronnen van de Jordaan. In de omgeving van deze stad vroeg Jezus aan Zijn leerlingen wie zij dachten dat Hij was. Petrus antwoordde: U bent de Messias, de Zoon van de levende God.", bijbelplaats: "Matteüs 16:13-16" },
        { naam: "Joppe",                 soort: "stad",   x: 38.8,  y: 56.86, tekst: "Een oude havenstad aan de Middellandse Zee. Vanuit Joppe probeerde de profeet Jona met een schip te vluchten. Later wekte Petrus hier Tabita op uit de dood, en op het dak van een huis kreeg hij een visioen van God.", bijbelplaats: "Jona 1:3 · Handelingen 9:36-42; 10:9-16" },
        { naam: "Lydda",                 soort: "stad",   x: 41.42, y: 60.78, tekst: "Een stadje op de weg van Jeruzalem naar de kust. Hier genas Petrus Eneas, een man die al acht jaar verlamd in bed lag. Het nieuws ging snel rond, en veel mensen gingen in de Heer geloven.", bijbelplaats: "Handelingen 9:32-35" },
        { naam: "Tyrus",                 soort: "stad",   x: 47.13, y: 9.02,  kant: "onder", tekst: "Een rijke havenstad van de Feniciërs, beroemd om haar purperen verf, die gemaakt werd van zeeslakken. Die verf was zo duur dat vooral koningen en rijke mensen zich purperen kleren konden veroorloven. Paulus bleef hier een week bij de christenen, die hem daarna tot op het strand wegbrachten.", bijbelplaats: "Handelingen 21:3-6" },
        { naam: "Kana",                  soort: "stad",   x: 49.12, y: 28.63, tekst: "Hier deed Jezus Zijn eerste wonder: op een bruiloft veranderde Hij water in wijn. Ook de leerling Natanaël kwam uit Kana. Waar het dorp precies lag, weten we niet zeker: verschillende plekken in Galilea komen ervoor in aanmerking.", bijbelplaats: "Johannes 2:1-11; 21:2" },
        { naam: "Betsaïda",              soort: "stad",   x: 55.5,  y: 23.0, tekst: "Een vissersplaats aan het meer van Galilea. Petrus, Andreas en de apostel Filippus kwamen hier vandaan. Vlak bij Betsaïda gaf Jezus vijfduizend mensen te eten. De andere Filippus, de zoon van Herodes, maakte er een stad van. Waar Betsaïda precies lag, zoeken archeologen nog steeds: er zijn twee plekken die ervoor in aanmerking komen.", bijbelplaats: "Johannes 1:44 · Lucas 9:10-17 · Josephus, Joodse oudheden 18.28" },
        { naam: "Emmaüs",                soort: "stad",   x: 43.28, y: 65.14, kant: "links", tekst: "Op de dag dat Jezus opstond uit de dood, liepen twee leerlingen van Jeruzalem naar Emmaüs. Onderweg liep Jezus met hen mee, maar ze herkenden Hem pas toen Hij het brood brak. Waar Emmaüs precies lag, weten we niet zeker. In de oude handschriften van Lucas staan zelfs twee verschillende afstanden tot Jeruzalem: ongeveer elf en ongeveer dertig kilometer.", bijbelplaats: "Lucas 24:13-35" },
        // bergen
        { naam: "Gerizim",               soort: "berg",   x: 48.54, y: 50.98, tekst: "De berg van de Samaritanen. Bij de waterput aan de voet van deze berg sprak Jezus met een Samaritaanse vrouw. Zij vertelde Hem dat haar volk God op deze berg aanbad. Tot op de dag van vandaag woont hier een kleine groep Samaritanen.", bijbelplaats: "Johannes 4:5-26" },
        { naam: "Tabor",                 soort: "berg",   x: 50.75, y: 31.88, kant: "onder", tekst: "Een ronde berg die los in het landschap staat. Al in het Oude Testament verzamelde Barak hier op aanwijzing van Debora zijn leger. Sinds de vierde eeuw wijzen christenen de Tabor aan als de berg waar het gezicht van Jezus begon te stralen als de zon. De Bijbel zelf noemt de naam van die berg niet.", bijbelplaats: "Rechters 4:6-14 · Matteüs 17:1-8" },
        { naam: "Hermon",                soort: "berg",   x: 65.1,  y: 4.3,   tekst: "De hoogste berg in de wijde omtrek, ruim 2800 meter hoog. In de winter ligt er sneeuw op de top. Het smeltwater van de Hermon voedt de bronnen van de Jordaan. In de Psalmen wordt de dauw van de Hermon bezongen als een zegen.", bijbelplaats: "Psalm 133:3" },  // op de getekende top
        // water
        { naam: "meer van Galilea",      soort: "water",  x: 54.9,  y: 28.0, merk: true, tekst: "Een groot meer met zoet water, ongeveer 21 kilometer lang. In de Bijbel heet het ook het meer van Gennesaret of het meer van Tiberias, en sommige vertalingen noemen het een zee. Petrus, Andreas, Jakobus en Johannes waren hier vissers. Tegen Petrus en Andreas zei Jezus: \"Kom, volg Mij, dan zal Ik jullie vissers van mensen maken.\" Op dit meer stilde Jezus de storm, en liep Hij over het water naar Zijn leerlingen.", bijbelplaats: "Marcus 1:16-20; 4:35-41; 6:45-51 · Lucas 5:1 · Johannes 6:1" },
        { naam: "Jordaan",               soort: "water",  x: 53.5,  y: 55.0,  merk: true, kant: "links",  tekst: "De belangrijkste rivier van het land. Hij stroomt van de Hermon door het meer van Galilea naar de Dode Zee. In de Jordaan doopte Johannes de mensen, en ook Jezus liet Zich hier dopen.", bijbelplaats: "Matteüs 3:5-6, 13-17" },
        { naam: "Dode Zee",              soort: "water",  x: 52.8,  y: 78.43, tekst: "Een meer met zulk zout water dat je erin blijft drijven, zonder te zwemmen. Er kunnen geen vissen in leven; daarom heet het de Dode Zee. In de Bijbel heet het de Zoutzee. In de tijd van Jezus was het groter dan nu. Daarom is het op deze kaart langer dan op een kaart van vandaag.", bijbelplaats: "Genesis 14:3" },
        { naam: "Middellandse Zee",      soort: "water",  x: 29.47, y: 47.06, tekst: "De grote zee aan de westkant. In de Bijbel heet hij gewoon de Grote Zee. Over deze zee maakte Paulus zijn lange reizen om overal over Jezus te vertellen, en een keer leed hij er zelfs schipbreuk.", bijbelplaats: "Jozua 1:4 · Handelingen 27:39-44" }
    ]
};

// --- Waar gebeurde het: kaart 2, Galilea en het noorden ---------------------
// Zelfde velden als kaart 1. Plaatsen die ook op kaart 1 staan, halen hun
// tekst, bijbelplaats en woordenboek daar vandaan (tekstVan), zodat die maar
// op één plek staan. De nieuwe plaatsen en het Hulemeer hebben nog geen
// tekst en zijn dus nog niet aanklikbaar.
const ONTDEK_KAART_GALILEA = {
    // ?v=1: omhoog als de kaart onder dezelfde bestandsnaam wordt vervangen.
    afbeelding: "images/kaarten/kaart2-galilea.webp?v=1",
    breedte: 2560,
    hoogte: 1440,
    titel: "Galilea en het noorden",
    kopTelefoon: "links",           // op de telefoon boven de zee, vrij van de Hermon
    uitleg: "Tik op een naam om meer te ontdekken.",
    voetnoot: "De grenzen van de streken zijn bij benadering getekend.",
    plaatsen: [
        // streken
        { naam: "Galilea",               soort: "streek", x: 39.0,  y: 45.0,  tekstVan: "kaart-land" },
        { naam: "Fenicië",               soort: "streek", x: 37.1,  y: 22.9,  tekstVan: "kaart-land" },
        { naam: "gebied van\nFilippus",  soort: "streek", x: 78.1,  y: 45.1,  tekstVan: "kaart-land" },
        { naam: "Dekapolis",             soort: "streek", x: 70.3,  y: 79.9,  tekstVan: "kaart-land" },
        { naam: "Samaria",               soort: "streek", x: 25.4,  y: 90.3,  tekstVan: "kaart-land" },
        // steden
        { naam: "Kafarnaüm",             soort: "stad",   x: 51.56, y: 50.7,  kant: "boven", tekstVan: "kaart-land" },
        { naam: "Betsaïda",              soort: "stad",   x: 55.86, y: 50.8,  tekstVan: "kaart-land" },
        { naam: "Chorazin",              soort: "stad",   x: 50.98, y: 44.6, tekst: "Een stadje in de heuvels boven het meer, vlak bij Kafarnaüm. Jezus deed hier veel wonderen, maar de mensen veranderden hun leven niet. Daarom sprak Hij een strenge waarschuwing uit over Chorazin. Jezus zei eens dat de schriftgeleerden \"op de stoel van Mozes\" zaten: zij legden de wet van Mozes uit. In de ruïnes van een synagoge die eeuwen later in Chorazin is gebouwd, vonden archeologen een stenen zetel die vaak een \"stoel van Mozes\" wordt genoemd.", bijbelplaats: "Matteüs 11:20-21; 23:2" },
        { naam: "Magdala",               soort: "stad",   x: 46.0,  y: 56.3,  kant: "links", tekst: "Een vissersplaats aan de westoever van het meer. Hier kwam Maria Magdalena vandaan: haar naam betekent \"Maria uit Magdala\". Jezus bevrijdde haar van boze geesten, en zij volgde Hem tot bij het kruis. Marcus vertelt dat de opgestane Jezus op de paasmorgen als eerste aan haar verscheen. In Magdala vonden archeologen een synagoge uit de tijd van Jezus.", bijbelplaats: "Lucas 8:1-2 · Marcus 16:9 · Johannes 19:25; 20:11-18" },
        { naam: "Tiberias",              soort: "stad",   x: 47.07, y: 62.5,  kant: "links", tekst: "Een nieuwe stad aan het meer, gebouwd door Herodes Antipas toen Jezus een jonge man was. Hij noemde de stad naar keizer Tiberius, en daarom heet het meer ook wel het meer van Tiberias. Johannes vertelt dat er boten uit Tiberias kwamen naar de plek waar Jezus brood had uitgedeeld aan de menigte.", bijbelplaats: "Johannes 6:1, 23; 21:1" },
        { naam: "Kana",                  soort: "stad",   x: 40.7,  y: 68.0,  tekstVan: "kaart-land" },
        { naam: "Nazaret",               soort: "stad",   x: 40.56, y: 75.0,  kant: "links", tekstVan: "kaart-land" },
        { naam: "Naïn",                  soort: "stad",   x: 42.83, y: 82.0, tekst: "Een dorp in het zuiden van Galilea. Toen Jezus hier aankwam, werd net de enige zoon van een weduwe naar het graf gedragen. Jezus kreeg medelijden met haar en zei: \"Huil maar niet.\" Hij wekte de jongen weer tot leven en gaf hem terug aan zijn moeder.", bijbelplaats: "Lucas 7:11-17" },
        { naam: "Gadara",                soort: "stad",   x: 61.3,  y: 72.9, tekst: "Een stad van de Dekapolis, met Griekse tempels en theaters. Matteüs vertelt dat Jezus in het gebied van Gadara twee mannen genas die door boze geesten werden geplaagd. De geesten gingen in een kudde varkens. Marcus en Lucas vertellen over één man, en in veel vertalingen noemen zij het gebied naar een andere stad, Gerasa. Waar het verhaal precies gebeurde, weten we niet zeker.", bijbelplaats: "Matteüs 8:28-34 · Marcus 5:1-20 · Lucas 8:26-39" },
        { naam: "Tyrus",                 soort: "stad",   x: 34.2,  y: 18.1,  tekstVan: "kaart-land" },
        { naam: "Ptolemaïs",             soort: "stad",   x: 27.9,  y: 52.8,  kant: "links", tekst: "Een oude havenstad aan de Middellandse Zee. In het Oude Testament heette ze Akko, en zo heet de stad nu weer. Na de tijd van Alexander de Grote kreeg ze de Griekse naam Ptolemaïs, naar koning Ptolemaeus van Egypte. Op weg naar Jeruzalem bleef Paulus hier een dag bij de christenen.", bijbelplaats: "Handelingen 21:7 · Rechters 1:31" },
        { naam: "Caesarea",              soort: "stad",   x: 17.8,  y: 95.0,  tekstVan: "kaart-land" },
        { naam: "Caesarea Filippi",      soort: "stad",   x: 59.4,  y: 16.0,  tekstVan: "kaart-land" },
        // bergen
        { naam: "Hermon",                soort: "berg",   x: 79.7,  y: 4.2,   kant: "links", tekstVan: "kaart-land" },
        { naam: "Tabor",                 soort: "berg",   x: 44.81, y: 76.3,  kant: "onder", tekstVan: "kaart-land" },
        { naam: "Karmel",                soort: "berg",   x: 25.0,  y: 72.9, tekst: "Een lange, groene bergrug langs de zee. Het woord karmel betekent \"boomgaard\" of \"vruchtbaar land\". Hier daagde de profeet Elia de profeten van de god Baäl uit. Elia bad, en God liet vuur uit de hemel vallen. Daarna bad Elia om regen, en na een lange droogte kwam er een wolkje op uit zee.", bijbelplaats: "1 Koningen 18:20-46" },
        { naam: "berg van de\nzaligsprekingen", soort: "berg", x: 45.2, y: 51.7, kant: "links", tekst: "Volgens een overlevering die teruggaat tot de vierde eeuw, hield Jezus op deze heuvel boven het meer de Bergrede. Hij begint daar met de zaligsprekingen: Hij zegt wie gelukkig te noemen zijn, of \"zalig\" zoals oudere vertalingen zeggen, zoals de zachtmoedigen en de vredestichters. De Bijbel zelf noemt de berg niet bij naam, dus waar het precies was, weten we niet zeker.", bijbelplaats: "Matteüs 5:1-12" },
        // water
        { naam: "meer van Galilea",      soort: "water",  x: 53.9,  y: 67.4,  tekstVan: "kaart-land" },
        { naam: "Hulemeer",              soort: "water",  x: 53.5,  y: 29.9,  merk: true, tekst: "Een klein, ondiep meer ten noorden van het meer van Galilea, vol riet en papyrus. In de tijd van Jezus stroomde de Jordaan erdoorheen, op weg naar het meer van Galilea. De Bijbel noemt dit meer niet bij naam. In de jaren vijftig werd het drooggelegd om er akkers van te maken. Later is een klein deel weer onder water gezet. Daar rusten nu elk najaar tienduizenden kraanvogels uit, op hun reis van Europa naar Afrika." },
        { naam: "Jordaan",               soort: "water",  x: 51.95, y: 79.9,  merk: true, tekstVan: "kaart-land" },
        { naam: "Middellandse Zee",      soort: "water",  x: 9.8,   y: 69.4,  tekstVan: "kaart-land" }
    ]
};

// --- Waar gebeurde het: kaart "Wie regeerde waar?" -------------------------
// Geen plaatsen maar gebieden per tijd (tijden > gebieden > vlakken). Nog
// achter de vlag HEERSERS_KAART_OPEN in script.js; te bekijken met
// ?heersers=aan. Inhoud letterlijk zoals aangeleverd.
//
// Streeklabels en legenda staan hier apart, vóór de aangeleverde config, zodat
// die in zijn geheel vervangen kan worden. script.js voegt ze samen.
//   streken  vaste labels op de kaart (x/y in procenten = de onderkant van de
//            streeknaam; de heerser staat er direct onder). heersers: per
//            tijd-id [tekst, gebied-id]; de tekst wisselt mee met de tijd en
//            krijgt de kleur van dat gebied. "\n" = nieuwe regel.
//   legenda  per tijd-id de regels van de legenda: kleur en tekst
const ONTDEK_KAART_HEERSERS_LAGEN = {
    streken: [
        { naam: "Fenicië", x: 49.4, y: 11.0, heersers: {
            geboorte:    ["stadhouder\nvan Syrië", "rome"],
            volwassen:   ["stadhouder\nvan Syrië", "rome"],
            handelingen: ["stadhouder\nvan Syrië", "rome"] } },
        { naam: "Galilea", x: 47.9, y: 27.5, heersers: {
            geboorte:    ["Herodes de Grote", "herodes-de-grote"],
            volwassen:   ["Herodes\nAntipas", "antipas"],
            handelingen: ["Herodes\nAgrippa", "agrippa"] } },
        { naam: "Samaria", x: 47.8, y: 46.5, heersers: {
            geboorte:    ["Herodes de Grote", "herodes-de-grote"],
            volwassen:   ["stadhouder\nPilatus", "pilatus"],
            handelingen: ["Herodes\nAgrippa", "agrippa"] } },
        { naam: "Judea", x: 42.0, y: 62.5, heersers: {
            geboorte:    ["Herodes de Grote", "herodes-de-grote"],
            volwassen:   ["stadhouder\nPilatus", "pilatus"],
            handelingen: ["Herodes\nAgrippa", "agrippa"] } },
        { naam: "Idumea", x: 44.1, y: 84.0, heersers: {
            geboorte:    ["Herodes de Grote", "herodes-de-grote"],
            volwassen:   ["stadhouder\nPilatus", "pilatus"],
            handelingen: ["Herodes\nAgrippa", "agrippa"] } },
        { naam: "Perea", x: 56.4, y: 54.0, heersers: {
            geboorte:    ["Herodes\nde Grote", "herodes-de-grote"],
            volwassen:   ["Herodes\nAntipas", "antipas"],
            handelingen: ["Herodes\nAgrippa", "agrippa"] } },
        { naam: "Dekapolis", x: 61.4, y: 37.0, heersers: {
            geboorte:    ["stadhouder\nvan Syrië", "rome"],
            volwassen:   ["stadhouder\nvan Syrië", "rome"],
            handelingen: ["stadhouder\nvan Syrië", "rome"] } },
        { naam: "Iturea en\nTrachonitis", x: 63.0, y: 16.0, heersers: {
            geboorte:    ["Herodes de Grote", "herodes-de-grote"],
            volwassen:   ["Filippus", "filippus"],
            handelingen: ["Herodes\nAgrippa", "agrippa"] } }
    ],
    legenda: {
        geboorte: [
            { kleur: "#8E44AD", tekst: "Koning uit de familie Herodes" },
            { kleur: "#D9534F", tekst: "Rome, met een stadhouder" }
        ],
        volwassen: [
            { kleur: "#D9534F", tekst: "Rome, met een stadhouder" },
            { kleur: "#2E86DE", tekst: "Viervorst Herodes Antipas" },
            { kleur: "#F39C12", tekst: "Viervorst Filippus" }
        ],
        handelingen: [
            { kleur: "#8E44AD", tekst: "Koning uit de familie Herodes" },
            { kleur: "#D9534F", tekst: "Rome, met een stadhouder" }
        ]
    }
};

// Kaart "Wie regeerde waar?" — teksten goedgekeurd door Roel (22 nov 2026), na controle door ChatGPT en Magisterium.
// Vlakken: x/y in procenten van de kaart (projectie van kaart 1), grenzen bij benadering.
const ONTDEK_KAART_HEERSERS = {
 "id": "kaart-heersers",
 "titel": "Wie regeerde waar?",
 "uitleg": "Kies een tijd en tik op een gekleurd gebied.",
 "voetnoot": "De grenzen zijn bij benadering getekend.",
 "afbeelding": "images/kaarten/kaart-heersers.webp?v=1",
 "breedte": 1672,
 "hoogte": 941,
 "artikelLink": {
  "tekst": "Wie is wie? De familie Herodes"
 },
 "tijden": [
  {
   "id": "geboorte",
   "knop": "Toen Jezus geboren werd",
   "gebieden": [
    {
     "id": "herodes-de-grote",
     "naam": "Herodes de Grote",
     "vensterTitel": "Herodes de Grote",
     "kleur": "#8E44AD",
     "label": [
      46.27,
      60.78
     ],
     "tekst": "Herodes de Grote was koning over bijna het hele land, maar geen vrije koning: hij kon alleen regeren zolang Rome hem steunde. Hij liet de tempel in Jeruzalem prachtig verbouwen en bouwde de havenstad Caesarea. Toen de wijzen kwamen vragen naar de pasgeboren koning van de Joden, schrok hij. Hij wilde het kind uit de weg ruimen, maar een engel waarschuwde Jozef in een droom. Jozef vluchtte met Maria en Jezus naar Egypte.",
     "bijbelplaats": "Matteüs 2:1-16 · Lucas 1:5",
     "woordenboek": "Koning (onder Rome)",
     "vlakken": [
      [
       [
        54.01,
        42.61
       ],
       [
        54.01,
        43.15
       ],
       [
        54.25,
        43.46
       ],
       [
        54.31,
        43.89
       ],
       [
        54.13,
        44.74
       ],
       [
        54.13,
        45.7
       ],
       [
        54.31,
        46.12
       ],
       [
        54.19,
        47.82
       ],
       [
        54.43,
        48.46
       ],
       [
        54.43,
        49.63
       ],
       [
        54.13,
        51.12
       ],
       [
        54.13,
        52.6
       ],
       [
        54.01,
        52.71
       ],
       [
        53.95,
        53.56
       ],
       [
        53.71,
        53.99
       ],
       [
        53.77,
        55.26
       ],
       [
        53.47,
        55.58
       ],
       [
        53.53,
        58.24
       ],
       [
        53.77,
        58.87
       ],
       [
        53.77,
        60.15
       ],
       [
        53.95,
        60.47
       ],
       [
        53.89,
        60.89
       ],
       [
        53.59,
        61.32
       ],
       [
        53.59,
        62.59
       ],
       [
        54.01,
        64.51
       ],
       [
        53.83,
        65.04
       ],
       [
        54.01,
        67.27
       ],
       [
        54.55,
        67.48
       ],
       [
        54.72,
        67.8
       ],
       [
        54.72,
        69.08
       ],
       [
        54.49,
        69.82
       ],
       [
        54.19,
        74.81
       ],
       [
        54.55,
        77.36
       ],
       [
        54.84,
        77.47
       ],
       [
        58.01,
        75.24
       ],
       [
        58.73,
        58.24
       ],
       [
        58.01,
        43.89
       ]
      ],
      [
       [
        64.83,
        2.34
       ],
       [
        63.64,
        1.7
       ],
       [
        62.26,
        1.7
       ],
       [
        62.14,
        0.85
       ],
       [
        61.18,
        0.53
       ],
       [
        61.06,
        0.0
       ],
       [
        58.37,
        0.0
       ],
       [
        57.95,
        1.06
       ],
       [
        57.48,
        1.38
       ],
       [
        57.3,
        1.81
       ],
       [
        57.12,
        1.49
       ],
       [
        57.36,
        0.96
       ],
       [
        57.42,
        0.0
       ],
       [
        51.85,
        0.0
       ],
       [
        51.85,
        13.71
       ],
       [
        49.04,
        15.62
       ],
       [
        46.41,
        19.66
       ],
       [
        45.33,
        27.21
       ],
       [
        45.63,
        35.28
       ],
       [
        43.18,
        34.64
       ],
       [
        43.06,
        33.79
       ],
       [
        43.24,
        33.26
       ],
       [
        43.24,
        32.52
       ],
       [
        42.4,
        30.61
       ],
       [
        41.63,
        30.5
       ],
       [
        41.57,
        31.35
       ],
       [
        41.15,
        32.52
       ],
       [
        41.21,
        34.01
       ],
       [
        40.97,
        34.86
       ],
       [
        40.97,
        36.34
       ],
       [
        40.73,
        36.88
       ],
       [
        40.43,
        41.02
       ],
       [
        40.25,
        41.13
       ],
       [
        40.01,
        43.25
       ],
       [
        39.77,
        43.78
       ],
       [
        39.77,
        45.27
       ],
       [
        39.29,
        48.67
       ],
       [
        39.06,
        49.73
       ],
       [
        38.76,
        50.05
       ],
       [
        38.52,
        52.5
       ],
       [
        38.16,
        53.13
       ],
       [
        38.04,
        54.52
       ],
       [
        37.62,
        55.69
       ],
       [
        37.38,
        57.39
       ],
       [
        37.08,
        58.24
       ],
       [
        37.02,
        60.04
       ],
       [
        36.24,
        61.74
       ],
       [
        35.41,
        65.78
       ],
       [
        35.05,
        67.06
       ],
       [
        34.45,
        68.23
       ],
       [
        34.33,
        69.29
       ],
       [
        34.09,
        69.71
       ],
       [
        33.37,
        72.37
       ],
       [
        32.95,
        73.11
       ],
       [
        32.54,
        74.6
       ],
       [
        31.88,
        75.45
       ],
       [
        31.88,
        76.2
       ],
       [
        31.52,
        76.94
       ],
       [
        31.28,
        80.34
       ],
       [
        37.92,
        90.22
       ],
       [
        45.16,
        98.62
       ],
       [
        45.51,
        98.62
       ],
       [
        50.54,
        94.37
       ],
       [
        50.54,
        93.94
       ],
       [
        50.0,
        93.3
       ],
       [
        49.94,
        92.45
       ],
       [
        49.52,
        92.03
       ],
       [
        49.22,
        91.29
       ],
       [
        49.28,
        89.27
       ],
       [
        50.06,
        87.78
       ],
       [
        50.06,
        86.82
       ],
       [
        49.82,
        85.87
       ],
       [
        49.64,
        83.53
       ],
       [
        49.88,
        81.83
       ],
       [
        49.88,
        80.77
       ],
       [
        50.06,
        80.34
       ],
       [
        49.88,
        77.36
       ],
       [
        50.18,
        75.66
       ],
       [
        50.18,
        73.33
       ],
       [
        50.66,
        72.05
       ],
       [
        50.78,
        70.99
       ],
       [
        51.26,
        69.82
       ],
       [
        51.44,
        68.86
       ],
       [
        51.97,
        67.91
       ],
       [
        52.33,
        67.69
       ],
       [
        52.51,
        67.27
       ],
       [
        52.75,
        67.27
       ],
       [
        53.11,
        61.0
       ],
       [
        53.35,
        60.89
       ],
       [
        53.35,
        58.87
       ],
       [
        53.11,
        58.13
       ],
       [
        53.05,
        55.69
       ],
       [
        53.23,
        55.37
       ],
       [
        53.23,
        54.3
       ],
       [
        53.53,
        53.56
       ],
       [
        53.53,
        52.71
       ],
       [
        53.71,
        52.5
       ],
       [
        53.71,
        51.54
       ],
       [
        53.95,
        50.37
       ],
       [
        53.59,
        42.4
       ],
       [
        53.41,
        42.19
       ],
       [
        52.27,
        38.58
       ],
       [
        52.45,
        38.36
       ],
       [
        53.89,
        38.89
       ],
       [
        53.77,
        38.26
       ],
       [
        53.83,
        36.98
       ],
       [
        54.13,
        36.66
       ],
       [
        54.07,
        35.07
       ],
       [
        53.83,
        33.79
       ],
       [
        53.83,
        30.71
       ],
       [
        53.35,
        28.37
       ],
       [
        53.35,
        27.42
       ],
       [
        52.99,
        26.89
       ],
       [
        52.81,
        26.04
       ],
       [
        52.93,
        25.29
       ],
       [
        53.47,
        24.02
       ],
       [
        53.89,
        23.49
       ],
       [
        54.25,
        23.38
       ],
       [
        54.37,
        21.79
       ],
       [
        54.25,
        18.92
       ],
       [
        54.37,
        18.6
       ],
       [
        54.49,
        12.11
       ],
       [
        55.26,
        8.82
       ],
       [
        55.32,
        7.23
       ],
       [
        56.04,
        3.61
       ],
       [
        56.58,
        2.87
       ],
       [
        57.0,
        1.81
       ],
       [
        57.18,
        1.91
       ],
       [
        57.06,
        2.44
       ],
       [
        56.22,
        4.04
       ],
       [
        56.16,
        4.89
       ],
       [
        55.62,
        7.23
       ],
       [
        55.56,
        8.93
       ],
       [
        54.84,
        11.69
       ],
       [
        54.72,
        14.88
       ],
       [
        54.84,
        17.11
       ],
       [
        54.67,
        17.22
       ],
       [
        54.9,
        22.85
       ],
       [
        54.96,
        23.27
       ],
       [
        55.2,
        23.27
       ],
       [
        55.62,
        23.91
       ],
       [
        55.74,
        24.55
       ],
       [
        56.82,
        24.55
       ],
       [
        57.36,
        24.97
       ],
       [
        64.59,
        24.97
       ],
       [
        70.51,
        23.49
       ],
       [
        72.07,
        9.78
       ],
       [
        69.2,
        9.78
       ],
       [
        69.14,
        10.84
       ],
       [
        68.36,
        10.73
       ],
       [
        67.34,
        9.88
       ],
       [
        65.73,
        10.1
       ],
       [
        65.73,
        10.95
       ],
       [
        66.09,
        11.48
       ],
       [
        66.03,
        11.8
       ],
       [
        65.79,
        11.8
       ],
       [
        65.25,
        11.26
       ],
       [
        64.29,
        10.84
       ],
       [
        64.35,
        9.99
       ],
       [
        64.59,
        9.88
       ],
       [
        64.59,
        8.93
       ],
       [
        64.06,
        8.93
       ],
       [
        63.76,
        9.56
       ],
       [
        63.52,
        9.46
       ],
       [
        63.52,
        8.82
       ],
       [
        63.82,
        8.71
       ],
       [
        64.0,
        8.08
       ],
       [
        64.35,
        7.97
       ],
       [
        64.41,
        5.74
       ],
       [
        63.94,
        5.74
       ],
       [
        63.4,
        6.16
       ],
       [
        63.4,
        7.44
       ],
       [
        63.22,
        7.33
       ],
       [
        63.22,
        6.8
       ],
       [
        62.74,
        6.8
       ],
       [
        62.02,
        7.65
       ],
       [
        61.9,
        8.82
       ],
       [
        62.8,
        8.71
       ],
       [
        62.86,
        9.46
       ],
       [
        63.52,
        9.56
       ],
       [
        63.46,
        9.88
       ],
       [
        62.2,
        11.37
       ],
       [
        62.02,
        11.26
       ],
       [
        62.08,
        10.1
       ],
       [
        61.42,
        10.1
       ],
       [
        61.42,
        10.84
       ],
       [
        61.18,
        10.84
       ],
       [
        61.12,
        10.31
       ],
       [
        61.3,
        10.2
       ],
       [
        61.3,
        9.03
       ],
       [
        60.83,
        9.03
       ],
       [
        59.51,
        10.2
       ],
       [
        59.45,
        11.05
       ],
       [
        59.27,
        10.95
       ],
       [
        59.27,
        10.41
       ],
       [
        59.09,
        10.41
       ],
       [
        59.03,
        10.1
       ],
       [
        58.67,
        10.1
       ],
       [
        58.61,
        9.67
       ],
       [
        58.19,
        9.56
       ],
       [
        58.25,
        9.14
       ],
       [
        58.61,
        8.93
       ],
       [
        58.97,
        8.08
       ],
       [
        59.45,
        7.55
       ],
       [
        60.17,
        7.44
       ],
       [
        60.17,
        7.01
       ],
       [
        60.59,
        6.38
       ],
       [
        61.18,
        6.27
       ],
       [
        61.24,
        5.42
       ],
       [
        62.5,
        5.53
       ],
       [
        62.86,
        4.99
       ],
       [
        63.7,
        4.89
       ],
       [
        64.11,
        3.83
       ],
       [
        64.41,
        3.72
       ],
       [
        65.37,
        4.04
       ],
       [
        65.37,
        2.44
       ]
      ]
     ]
    },
    {
     "id": "rome",
     "naam": "Rome",
     "vensterTitel": "Rome en de keizer",
     "kleur": "#D9534F",
     "label": [
      61.57,
      35.29
     ],
     "tekst": "Boven Herodes stond de keizer in Rome, Augustus. Lucas vertelt dat hij het bevel gaf voor een volkstelling. Daardoor moesten Jozef en Maria naar Betlehem reizen.",
     "bijbelplaats": "Lucas 2:1-5",
     "woordenboek": "Keizer",
     "vlakken": [
      [
       [
        57.66,
        25.08
       ],
       [
        57.66,
        25.82
       ],
       [
        57.89,
        26.14
       ],
       [
        58.37,
        27.42
       ],
       [
        58.43,
        28.06
       ],
       [
        58.61,
        28.27
       ],
       [
        58.31,
        30.61
       ],
       [
        57.78,
        31.77
       ],
       [
        57.36,
        32.2
       ],
       [
        56.88,
        32.31
       ],
       [
        56.82,
        31.03
       ],
       [
        56.16,
        30.92
       ],
       [
        56.16,
        32.31
       ],
       [
        55.98,
        32.41
       ],
       [
        55.26,
        31.77
       ],
       [
        54.96,
        31.03
       ],
       [
        54.96,
        30.61
       ],
       [
        54.31,
        30.71
       ],
       [
        54.19,
        31.46
       ],
       [
        54.25,
        34.01
       ],
       [
        54.37,
        34.11
       ],
       [
        54.55,
        36.77
       ],
       [
        54.19,
        37.09
       ],
       [
        54.19,
        38.15
       ],
       [
        54.49,
        38.68
       ],
       [
        54.55,
        39.32
       ],
       [
        54.37,
        39.64
       ],
       [
        54.37,
        40.6
       ],
       [
        54.13,
        41.34
       ],
       [
        54.13,
        42.08
       ],
       [
        54.67,
        42.51
       ],
       [
        58.37,
        43.89
       ],
       [
        61.06,
        49.95
       ],
       [
        61.42,
        49.95
       ],
       [
        67.64,
        43.15
       ],
       [
        67.64,
        42.61
       ],
       [
        64.0,
        25.08
       ]
      ],
      [
       [
        51.85,
        0.0
       ],
       [
        49.52,
        0.0
       ],
       [
        49.22,
        0.64
       ],
       [
        48.44,
        1.49
       ],
       [
        48.39,
        2.34
       ],
       [
        47.85,
        3.51
       ],
       [
        47.85,
        5.21
       ],
       [
        47.49,
        6.27
       ],
       [
        47.49,
        7.23
       ],
       [
        46.77,
        8.4
       ],
       [
        46.77,
        9.25
       ],
       [
        47.01,
        9.56
       ],
       [
        46.89,
        10.95
       ],
       [
        46.65,
        11.37
       ],
       [
        46.47,
        12.43
       ],
       [
        46.17,
        12.54
       ],
       [
        45.93,
        13.71
       ],
       [
        45.28,
        14.13
       ],
       [
        44.92,
        14.98
       ],
       [
        44.98,
        16.15
       ],
       [
        44.68,
        16.68
       ],
       [
        44.74,
        17.85
       ],
       [
        44.38,
        18.92
       ],
       [
        44.08,
        23.06
       ],
       [
        43.24,
        24.87
       ],
       [
        43.0,
        25.82
       ],
       [
        41.99,
        25.61
       ],
       [
        41.75,
        26.14
       ],
       [
        41.63,
        30.29
       ],
       [
        42.46,
        30.5
       ],
       [
        43.36,
        32.62
       ],
       [
        43.42,
        33.05
       ],
       [
        43.18,
        33.9
       ],
       [
        43.24,
        34.54
       ],
       [
        45.69,
        35.18
       ],
       [
        45.33,
        27.21
       ],
       [
        46.41,
        19.66
       ],
       [
        49.04,
        15.62
       ],
       [
        51.85,
        13.71
       ]
      ]
     ]
    }
   ]
  },
  {
   "id": "volwassen",
   "knop": "Toen Jezus volwassen was",
   "gebieden": [
    {
     "id": "pilatus",
     "naam": "Pilatus",
     "vensterTitel": "Pilatus",
     "kleur": "#D9534F",
     "label": [
      45.71,
      64.71
     ],
     "tekst": "Hier regeerde geen koning. Een zoon van Herodes, Archelaüs, regeerde zo slecht dat Rome hem afzette. Daarna bestuurde Rome dit gebied zelf, met een stadhouder die de keizer stuurde. In de tijd van Jezus was dat Pontius Pilatus. Hij woonde in Caesarea aan zee en kwam met de grote feesten naar Jeruzalem. Daar werd Jezus bij hem gebracht, en hij veroordeelde Hem tot de kruisdood.",
     "bijbelplaats": "Matteüs 2:22; 27:2, 11-26 · Lucas 3:1 · Pilatussteen, Caesarea",
     "woordenboek": "Stadhouder (landvoogd)",
     "vlakken": [
      [
       [
        41.63,
        30.5
       ],
       [
        41.57,
        31.35
       ],
       [
        41.15,
        32.52
       ],
       [
        41.21,
        34.01
       ],
       [
        40.97,
        34.86
       ],
       [
        40.97,
        36.34
       ],
       [
        40.73,
        36.88
       ],
       [
        40.43,
        41.02
       ],
       [
        40.25,
        41.13
       ],
       [
        40.01,
        43.25
       ],
       [
        39.77,
        43.78
       ],
       [
        39.77,
        45.27
       ],
       [
        39.29,
        48.67
       ],
       [
        39.06,
        49.73
       ],
       [
        38.76,
        50.05
       ],
       [
        38.52,
        52.5
       ],
       [
        38.16,
        53.13
       ],
       [
        38.04,
        54.52
       ],
       [
        37.62,
        55.69
       ],
       [
        37.38,
        57.39
       ],
       [
        37.08,
        58.24
       ],
       [
        37.02,
        60.04
       ],
       [
        36.24,
        61.74
       ],
       [
        35.41,
        65.78
       ],
       [
        35.05,
        67.06
       ],
       [
        34.45,
        68.23
       ],
       [
        34.33,
        69.29
       ],
       [
        34.09,
        69.71
       ],
       [
        33.37,
        72.37
       ],
       [
        32.95,
        73.11
       ],
       [
        32.54,
        74.6
       ],
       [
        31.88,
        75.45
       ],
       [
        31.88,
        76.2
       ],
       [
        31.46,
        77.36
       ],
       [
        31.28,
        80.34
       ],
       [
        37.92,
        90.22
       ],
       [
        45.16,
        98.62
       ],
       [
        45.51,
        98.62
       ],
       [
        50.54,
        94.37
       ],
       [
        50.54,
        93.94
       ],
       [
        50.0,
        93.3
       ],
       [
        49.94,
        92.45
       ],
       [
        49.52,
        92.03
       ],
       [
        49.22,
        91.29
       ],
       [
        49.28,
        89.27
       ],
       [
        50.06,
        87.78
       ],
       [
        50.06,
        86.82
       ],
       [
        49.64,
        84.38
       ],
       [
        49.88,
        80.77
       ],
       [
        50.06,
        80.34
       ],
       [
        49.88,
        77.36
       ],
       [
        50.18,
        75.66
       ],
       [
        50.18,
        73.33
       ],
       [
        50.72,
        71.84
       ],
       [
        50.78,
        70.99
       ],
       [
        51.26,
        69.82
       ],
       [
        51.44,
        68.86
       ],
       [
        51.97,
        67.91
       ],
       [
        52.33,
        67.69
       ],
       [
        52.51,
        67.27
       ],
       [
        52.75,
        67.27
       ],
       [
        53.23,
        59.4
       ],
       [
        53.05,
        55.69
       ],
       [
        53.23,
        55.37
       ],
       [
        53.23,
        54.3
       ],
       [
        53.47,
        53.35
       ],
       [
        53.65,
        43.04
       ],
       [
        52.21,
        38.36
       ],
       [
        48.98,
        37.19
       ],
       [
        45.75,
        35.28
       ],
       [
        43.18,
        34.64
       ],
       [
        43.06,
        33.79
       ],
       [
        43.24,
        33.26
       ],
       [
        43.24,
        32.52
       ],
       [
        42.4,
        30.61
       ]
      ]
     ]
    },
    {
     "id": "antipas",
     "naam": "Herodes\nAntipas",
     "vensterTitel": "Herodes Antipas",
     "kleur": "#2E86DE",
     "label": [
      47.3,
      25.0
     ],
     "tekst": "Een zoon van Herodes de Grote. Zijn officiële titel was viervorst: hij regeerde over een deel van het land, in dienst van Rome. Marcus noemt hem toch koning. Hij bouwde de stad Tiberias en liet Johannes de Doper gevangennemen en doden. Jezus noemde hem \"die vos\". Toen Pilatus hoorde dat Jezus uit Galilea kwam, stuurde hij Hem naar Herodes, want Galilea was zijn gebied.",
     "bijbelplaats": "Lucas 3:1; 13:31-32; 23:6-12 · Marcus 6:14-29",
     "woordenboek": "Tetrarch (viervorst)",
     "vlakken": [
      [
       [
        54.01,
        42.61
       ],
       [
        54.01,
        43.15
       ],
       [
        54.25,
        43.46
       ],
       [
        54.31,
        43.89
       ],
       [
        54.13,
        44.74
       ],
       [
        54.13,
        45.7
       ],
       [
        54.31,
        46.12
       ],
       [
        54.19,
        47.82
       ],
       [
        54.43,
        48.46
       ],
       [
        54.43,
        49.63
       ],
       [
        54.13,
        51.12
       ],
       [
        54.13,
        52.6
       ],
       [
        54.01,
        52.71
       ],
       [
        53.95,
        53.56
       ],
       [
        53.71,
        53.99
       ],
       [
        53.77,
        55.26
       ],
       [
        53.47,
        55.58
       ],
       [
        53.53,
        58.24
       ],
       [
        53.77,
        58.87
       ],
       [
        53.77,
        60.15
       ],
       [
        53.95,
        60.47
       ],
       [
        53.89,
        60.89
       ],
       [
        53.59,
        61.32
       ],
       [
        53.59,
        62.59
       ],
       [
        54.01,
        64.51
       ],
       [
        53.83,
        65.04
       ],
       [
        54.01,
        67.27
       ],
       [
        54.55,
        67.48
       ],
       [
        54.72,
        67.8
       ],
       [
        54.72,
        69.08
       ],
       [
        54.49,
        69.82
       ],
       [
        54.19,
        74.81
       ],
       [
        54.55,
        77.36
       ],
       [
        54.84,
        77.47
       ],
       [
        58.01,
        75.24
       ],
       [
        58.73,
        58.24
       ],
       [
        58.01,
        43.89
       ]
      ],
      [
       [
        51.73,
        13.82
       ],
       [
        49.04,
        15.62
       ],
       [
        46.35,
        19.87
       ],
       [
        45.33,
        27.21
       ],
       [
        45.69,
        35.6
       ],
       [
        49.22,
        37.3
       ],
       [
        53.89,
        38.89
       ],
       [
        53.77,
        38.26
       ],
       [
        53.83,
        36.98
       ],
       [
        54.13,
        36.66
       ],
       [
        54.13,
        35.81
       ],
       [
        53.83,
        33.79
       ],
       [
        53.83,
        30.71
       ],
       [
        53.35,
        28.37
       ],
       [
        53.35,
        27.42
       ],
       [
        52.99,
        26.89
       ],
       [
        52.81,
        26.04
       ],
       [
        52.93,
        25.29
       ],
       [
        53.47,
        24.02
       ],
       [
        53.89,
        23.49
       ],
       [
        54.25,
        23.38
       ],
       [
        54.37,
        19.98
       ],
       [
        54.25,
        19.55
       ],
       [
        54.37,
        16.15
       ],
       [
        52.45,
        14.24
       ]
      ]
     ]
    },
    {
     "id": "filippus",
     "naam": "Filippus",
     "vensterTitel": "Filippus",
     "kleur": "#F39C12",
     "label": [
      63.06,
      13.73
     ],
     "tekst": "Ook een zoon van Herodes de Grote, en net als Antipas viervorst. Hij bouwde de plaats Paneas uit tot een stad en noemde die naar de keizer: Caesarea. Om haar te onderscheiden van Caesarea aan zee, heette ze Caesarea Filippi. Daar vroeg Jezus aan Zijn leerlingen: \"Wie zeggen jullie dat Ik ben?\" Deze Filippus is niet de apostel Filippus.",
     "bijbelplaats": "Lucas 3:1 · Matteüs 16:13-16",
     "woordenboek": "Tetrarch (viervorst)",
     "vlakken": [
      [
       [
        51.85,
        0.0
       ],
       [
        51.85,
        13.71
       ],
       [
        54.13,
        15.94
       ],
       [
        54.37,
        15.94
       ],
       [
        54.55,
        11.58
       ],
       [
        55.26,
        8.82
       ],
       [
        55.32,
        7.23
       ],
       [
        55.92,
        3.93
       ],
       [
        57.0,
        1.81
       ],
       [
        57.18,
        1.91
       ],
       [
        57.06,
        2.44
       ],
       [
        56.22,
        4.04
       ],
       [
        56.16,
        4.89
       ],
       [
        55.62,
        7.23
       ],
       [
        55.56,
        8.93
       ],
       [
        54.84,
        11.69
       ],
       [
        54.72,
        14.88
       ],
       [
        54.84,
        17.11
       ],
       [
        54.72,
        17.22
       ],
       [
        54.9,
        22.85
       ],
       [
        54.96,
        23.27
       ],
       [
        55.2,
        23.27
       ],
       [
        55.62,
        23.91
       ],
       [
        55.74,
        24.55
       ],
       [
        56.82,
        24.55
       ],
       [
        57.36,
        24.97
       ],
       [
        64.59,
        24.97
       ],
       [
        70.51,
        23.49
       ],
       [
        72.07,
        9.78
       ],
       [
        69.2,
        9.78
       ],
       [
        69.14,
        10.84
       ],
       [
        68.36,
        10.73
       ],
       [
        67.34,
        9.88
       ],
       [
        65.73,
        10.1
       ],
       [
        65.73,
        10.95
       ],
       [
        66.09,
        11.48
       ],
       [
        66.03,
        11.8
       ],
       [
        65.79,
        11.8
       ],
       [
        65.25,
        11.26
       ],
       [
        64.29,
        10.84
       ],
       [
        64.35,
        9.99
       ],
       [
        64.59,
        9.88
       ],
       [
        64.59,
        8.93
       ],
       [
        64.06,
        8.93
       ],
       [
        63.76,
        9.56
       ],
       [
        63.52,
        9.46
       ],
       [
        63.52,
        8.82
       ],
       [
        63.82,
        8.71
       ],
       [
        64.0,
        8.08
       ],
       [
        64.35,
        7.97
       ],
       [
        64.41,
        5.74
       ],
       [
        63.94,
        5.74
       ],
       [
        63.4,
        6.16
       ],
       [
        63.4,
        7.44
       ],
       [
        63.22,
        7.33
       ],
       [
        63.22,
        6.8
       ],
       [
        62.74,
        6.8
       ],
       [
        62.2,
        7.33
       ],
       [
        61.9,
        7.97
       ],
       [
        61.9,
        8.82
       ],
       [
        62.8,
        8.71
       ],
       [
        62.86,
        9.46
       ],
       [
        63.52,
        9.56
       ],
       [
        63.46,
        9.88
       ],
       [
        62.62,
        10.95
       ],
       [
        62.08,
        11.37
       ],
       [
        62.08,
        10.1
       ],
       [
        61.42,
        10.1
       ],
       [
        61.42,
        10.84
       ],
       [
        61.24,
        10.95
       ],
       [
        61.12,
        10.31
       ],
       [
        61.3,
        10.2
       ],
       [
        61.3,
        9.03
       ],
       [
        60.83,
        9.03
       ],
       [
        59.51,
        10.2
       ],
       [
        59.51,
        10.95
       ],
       [
        59.33,
        11.05
       ],
       [
        59.27,
        10.41
       ],
       [
        59.09,
        10.41
       ],
       [
        59.03,
        10.1
       ],
       [
        58.67,
        10.1
       ],
       [
        58.61,
        9.67
       ],
       [
        58.19,
        9.56
       ],
       [
        58.19,
        9.25
       ],
       [
        58.61,
        8.93
       ],
       [
        58.97,
        8.08
       ],
       [
        59.57,
        7.44
       ],
       [
        60.17,
        7.44
       ],
       [
        60.17,
        7.01
       ],
       [
        60.59,
        6.38
       ],
       [
        61.18,
        6.27
       ],
       [
        61.24,
        5.42
       ],
       [
        62.5,
        5.53
       ],
       [
        62.86,
        4.99
       ],
       [
        63.7,
        4.89
       ],
       [
        64.11,
        3.83
       ],
       [
        64.41,
        3.72
       ],
       [
        65.37,
        4.04
       ],
       [
        65.37,
        2.44
       ],
       [
        63.64,
        1.7
       ],
       [
        62.26,
        1.7
       ],
       [
        62.14,
        0.85
       ],
       [
        61.18,
        0.53
       ],
       [
        61.06,
        0.0
       ],
       [
        58.37,
        0.0
       ],
       [
        57.95,
        1.06
       ],
       [
        57.48,
        1.38
       ],
       [
        57.3,
        1.81
       ],
       [
        57.12,
        1.49
       ],
       [
        57.36,
        0.96
       ],
       [
        57.42,
        0.0
       ]
      ]
     ]
    },
    {
     "id": "rome",
     "naam": "Rome",
     "vensterTitel": "Rome en de keizer",
     "kleur": "#D9534F",
     "label": [
      61.57,
      35.29
     ],
     "tekst": "De keizer in Rome was nu Tiberius. Rome regeerde op twee manieren. Soms liet het een vorst uit het land zelf regeren, zoals Herodes Antipas, die trouw moest zijn aan de keizer. Soms bestuurde Rome een gebied zelf, met een eigen stadhouder, zoals Pilatus. In Judea, waar Rome zelf bestuurde, betaalden de mensen belasting aan de keizer. Daarom vroegen ze Jezus in Jeruzalem of dat wel mocht.",
     "bijbelplaats": "Lucas 3:1; 20:20-25",
     "woordenboek": "Keizer",
     "vlakken": [
      [
       [
        57.66,
        25.08
       ],
       [
        57.66,
        25.82
       ],
       [
        57.89,
        26.14
       ],
       [
        58.37,
        27.42
       ],
       [
        58.43,
        28.06
       ],
       [
        58.61,
        28.27
       ],
       [
        58.31,
        30.61
       ],
       [
        57.78,
        31.77
       ],
       [
        57.36,
        32.2
       ],
       [
        56.88,
        32.31
       ],
       [
        56.82,
        31.03
       ],
       [
        56.16,
        30.92
       ],
       [
        56.16,
        32.31
       ],
       [
        55.98,
        32.41
       ],
       [
        55.26,
        31.77
       ],
       [
        54.96,
        31.03
       ],
       [
        54.96,
        30.61
       ],
       [
        54.31,
        30.71
       ],
       [
        54.19,
        31.46
       ],
       [
        54.25,
        34.01
       ],
       [
        54.37,
        34.11
       ],
       [
        54.55,
        36.77
       ],
       [
        54.19,
        37.09
       ],
       [
        54.19,
        38.15
       ],
       [
        54.49,
        38.68
       ],
       [
        54.55,
        39.32
       ],
       [
        54.37,
        39.64
       ],
       [
        54.37,
        40.6
       ],
       [
        54.13,
        41.34
       ],
       [
        54.13,
        42.08
       ],
       [
        54.67,
        42.51
       ],
       [
        58.37,
        43.89
       ],
       [
        61.06,
        49.95
       ],
       [
        61.42,
        49.95
       ],
       [
        67.64,
        43.15
       ],
       [
        67.64,
        42.61
       ],
       [
        64.0,
        25.08
       ]
      ],
      [
       [
        51.85,
        0.0
       ],
       [
        49.52,
        0.0
       ],
       [
        49.22,
        0.64
       ],
       [
        48.44,
        1.49
       ],
       [
        48.39,
        2.34
       ],
       [
        47.85,
        3.51
       ],
       [
        47.85,
        5.21
       ],
       [
        47.49,
        6.27
       ],
       [
        47.49,
        7.23
       ],
       [
        46.77,
        8.4
       ],
       [
        46.77,
        9.25
       ],
       [
        47.01,
        9.56
       ],
       [
        46.89,
        10.95
       ],
       [
        46.65,
        11.37
       ],
       [
        46.47,
        12.43
       ],
       [
        46.17,
        12.54
       ],
       [
        45.93,
        13.71
       ],
       [
        45.28,
        14.13
       ],
       [
        44.92,
        14.98
       ],
       [
        44.98,
        16.15
       ],
       [
        44.68,
        16.68
       ],
       [
        44.74,
        17.85
       ],
       [
        44.38,
        18.92
       ],
       [
        44.08,
        23.06
       ],
       [
        43.24,
        24.87
       ],
       [
        43.0,
        25.82
       ],
       [
        41.99,
        25.61
       ],
       [
        41.75,
        26.14
       ],
       [
        41.63,
        30.29
       ],
       [
        42.46,
        30.5
       ],
       [
        43.36,
        32.62
       ],
       [
        43.42,
        33.05
       ],
       [
        43.18,
        33.9
       ],
       [
        43.24,
        34.54
       ],
       [
        45.69,
        35.18
       ],
       [
        45.33,
        27.21
       ],
       [
        46.41,
        19.66
       ],
       [
        49.04,
        15.62
       ],
       [
        51.85,
        13.71
       ]
      ]
     ]
    }
   ]
  },
  {
   "id": "handelingen",
   "knop": "In de tijd van Handelingen",
   "gebieden": [
    {
     "id": "agrippa",
     "naam": "Herodes Agrippa",
     "vensterTitel": "Herodes Agrippa",
     "kleur": "#8E44AD",
     "label": [
      46.27,
      60.78
     ],
     "tekst": "Een kleinzoon van Herodes de Grote. Hij kreeg van de keizers stap voor stap bijna het hele land dat zijn grootvader had gehad. Hij liet de apostel Jakobus doden en Petrus gevangenzetten, maar in de nacht bevrijdde een engel Petrus. Kort daarna stierf Herodes in Caesarea. Daarna kwam Judea weer onder Romeinse stadhouders. Voor twee van hen, Felix en Festus, moest Paulus later verschijnen.",
     "bijbelplaats": "Handelingen 12:1-23; 24:1-10; 25:1-12",
     "woordenboek": "Koning (onder Rome)",
     "vlakken": [
      [
       [
        54.01,
        42.61
       ],
       [
        54.01,
        43.15
       ],
       [
        54.25,
        43.46
       ],
       [
        54.31,
        43.89
       ],
       [
        54.13,
        44.74
       ],
       [
        54.13,
        45.7
       ],
       [
        54.31,
        46.12
       ],
       [
        54.19,
        47.82
       ],
       [
        54.43,
        48.46
       ],
       [
        54.43,
        49.63
       ],
       [
        54.13,
        51.12
       ],
       [
        54.13,
        52.6
       ],
       [
        54.01,
        52.71
       ],
       [
        53.95,
        53.56
       ],
       [
        53.71,
        53.99
       ],
       [
        53.77,
        55.26
       ],
       [
        53.47,
        55.58
       ],
       [
        53.53,
        58.24
       ],
       [
        53.77,
        58.87
       ],
       [
        53.77,
        60.15
       ],
       [
        53.95,
        60.47
       ],
       [
        53.89,
        60.89
       ],
       [
        53.59,
        61.32
       ],
       [
        53.59,
        62.59
       ],
       [
        54.01,
        64.51
       ],
       [
        53.83,
        65.04
       ],
       [
        54.01,
        67.27
       ],
       [
        54.55,
        67.48
       ],
       [
        54.72,
        67.8
       ],
       [
        54.72,
        69.08
       ],
       [
        54.49,
        69.82
       ],
       [
        54.19,
        74.81
       ],
       [
        54.55,
        77.36
       ],
       [
        54.84,
        77.47
       ],
       [
        58.01,
        75.24
       ],
       [
        58.73,
        58.24
       ],
       [
        58.01,
        43.89
       ]
      ],
      [
       [
        64.83,
        2.34
       ],
       [
        63.64,
        1.7
       ],
       [
        62.26,
        1.7
       ],
       [
        62.14,
        0.85
       ],
       [
        61.18,
        0.53
       ],
       [
        61.06,
        0.0
       ],
       [
        58.37,
        0.0
       ],
       [
        57.95,
        1.06
       ],
       [
        57.48,
        1.38
       ],
       [
        57.3,
        1.81
       ],
       [
        57.12,
        1.49
       ],
       [
        57.36,
        0.96
       ],
       [
        57.42,
        0.0
       ],
       [
        51.85,
        0.0
       ],
       [
        51.85,
        13.71
       ],
       [
        49.04,
        15.62
       ],
       [
        46.41,
        19.66
       ],
       [
        45.33,
        27.21
       ],
       [
        45.63,
        35.28
       ],
       [
        43.18,
        34.64
       ],
       [
        43.06,
        33.79
       ],
       [
        43.24,
        33.26
       ],
       [
        43.24,
        32.52
       ],
       [
        42.4,
        30.61
       ],
       [
        41.63,
        30.5
       ],
       [
        41.57,
        31.35
       ],
       [
        41.15,
        32.52
       ],
       [
        41.21,
        34.01
       ],
       [
        40.97,
        34.86
       ],
       [
        40.97,
        36.34
       ],
       [
        40.73,
        36.88
       ],
       [
        40.43,
        41.02
       ],
       [
        40.25,
        41.13
       ],
       [
        40.01,
        43.25
       ],
       [
        39.77,
        43.78
       ],
       [
        39.77,
        45.27
       ],
       [
        39.29,
        48.67
       ],
       [
        39.06,
        49.73
       ],
       [
        38.76,
        50.05
       ],
       [
        38.52,
        52.5
       ],
       [
        38.16,
        53.13
       ],
       [
        38.04,
        54.52
       ],
       [
        37.62,
        55.69
       ],
       [
        37.38,
        57.39
       ],
       [
        37.08,
        58.24
       ],
       [
        37.02,
        60.04
       ],
       [
        36.24,
        61.74
       ],
       [
        35.41,
        65.78
       ],
       [
        35.05,
        67.06
       ],
       [
        34.45,
        68.23
       ],
       [
        34.33,
        69.29
       ],
       [
        34.09,
        69.71
       ],
       [
        33.37,
        72.37
       ],
       [
        32.95,
        73.11
       ],
       [
        32.54,
        74.6
       ],
       [
        31.88,
        75.45
       ],
       [
        31.88,
        76.2
       ],
       [
        31.52,
        76.94
       ],
       [
        31.28,
        80.34
       ],
       [
        37.92,
        90.22
       ],
       [
        45.16,
        98.62
       ],
       [
        45.51,
        98.62
       ],
       [
        50.54,
        94.37
       ],
       [
        50.54,
        93.94
       ],
       [
        50.0,
        93.3
       ],
       [
        49.94,
        92.45
       ],
       [
        49.52,
        92.03
       ],
       [
        49.22,
        91.29
       ],
       [
        49.28,
        89.27
       ],
       [
        50.06,
        87.78
       ],
       [
        50.06,
        86.82
       ],
       [
        49.82,
        85.87
       ],
       [
        49.64,
        83.53
       ],
       [
        49.88,
        81.83
       ],
       [
        49.88,
        80.77
       ],
       [
        50.06,
        80.34
       ],
       [
        49.88,
        77.36
       ],
       [
        50.18,
        75.66
       ],
       [
        50.18,
        73.33
       ],
       [
        50.66,
        72.05
       ],
       [
        50.78,
        70.99
       ],
       [
        51.26,
        69.82
       ],
       [
        51.44,
        68.86
       ],
       [
        51.97,
        67.91
       ],
       [
        52.33,
        67.69
       ],
       [
        52.51,
        67.27
       ],
       [
        52.75,
        67.27
       ],
       [
        53.11,
        61.0
       ],
       [
        53.35,
        60.89
       ],
       [
        53.35,
        58.87
       ],
       [
        53.11,
        58.13
       ],
       [
        53.05,
        55.69
       ],
       [
        53.23,
        55.37
       ],
       [
        53.23,
        54.3
       ],
       [
        53.53,
        53.56
       ],
       [
        53.53,
        52.71
       ],
       [
        53.71,
        52.5
       ],
       [
        53.71,
        51.54
       ],
       [
        53.95,
        50.37
       ],
       [
        53.59,
        42.4
       ],
       [
        53.41,
        42.19
       ],
       [
        52.27,
        38.58
       ],
       [
        52.45,
        38.36
       ],
       [
        53.89,
        38.89
       ],
       [
        53.77,
        38.26
       ],
       [
        53.83,
        36.98
       ],
       [
        54.13,
        36.66
       ],
       [
        54.07,
        35.07
       ],
       [
        53.83,
        33.79
       ],
       [
        53.83,
        30.71
       ],
       [
        53.35,
        28.37
       ],
       [
        53.35,
        27.42
       ],
       [
        52.99,
        26.89
       ],
       [
        52.81,
        26.04
       ],
       [
        52.93,
        25.29
       ],
       [
        53.47,
        24.02
       ],
       [
        53.89,
        23.49
       ],
       [
        54.25,
        23.38
       ],
       [
        54.37,
        21.79
       ],
       [
        54.25,
        18.92
       ],
       [
        54.37,
        18.6
       ],
       [
        54.49,
        12.11
       ],
       [
        55.26,
        8.82
       ],
       [
        55.32,
        7.23
       ],
       [
        56.04,
        3.61
       ],
       [
        56.58,
        2.87
       ],
       [
        57.0,
        1.81
       ],
       [
        57.18,
        1.91
       ],
       [
        57.06,
        2.44
       ],
       [
        56.22,
        4.04
       ],
       [
        56.16,
        4.89
       ],
       [
        55.62,
        7.23
       ],
       [
        55.56,
        8.93
       ],
       [
        54.84,
        11.69
       ],
       [
        54.72,
        14.88
       ],
       [
        54.84,
        17.11
       ],
       [
        54.67,
        17.22
       ],
       [
        54.9,
        22.85
       ],
       [
        54.96,
        23.27
       ],
       [
        55.2,
        23.27
       ],
       [
        55.62,
        23.91
       ],
       [
        55.74,
        24.55
       ],
       [
        56.82,
        24.55
       ],
       [
        57.36,
        24.97
       ],
       [
        64.59,
        24.97
       ],
       [
        70.51,
        23.49
       ],
       [
        72.07,
        9.78
       ],
       [
        69.2,
        9.78
       ],
       [
        69.14,
        10.84
       ],
       [
        68.36,
        10.73
       ],
       [
        67.34,
        9.88
       ],
       [
        65.73,
        10.1
       ],
       [
        65.73,
        10.95
       ],
       [
        66.09,
        11.48
       ],
       [
        66.03,
        11.8
       ],
       [
        65.79,
        11.8
       ],
       [
        65.25,
        11.26
       ],
       [
        64.29,
        10.84
       ],
       [
        64.35,
        9.99
       ],
       [
        64.59,
        9.88
       ],
       [
        64.59,
        8.93
       ],
       [
        64.06,
        8.93
       ],
       [
        63.76,
        9.56
       ],
       [
        63.52,
        9.46
       ],
       [
        63.52,
        8.82
       ],
       [
        63.82,
        8.71
       ],
       [
        64.0,
        8.08
       ],
       [
        64.35,
        7.97
       ],
       [
        64.41,
        5.74
       ],
       [
        63.94,
        5.74
       ],
       [
        63.4,
        6.16
       ],
       [
        63.4,
        7.44
       ],
       [
        63.22,
        7.33
       ],
       [
        63.22,
        6.8
       ],
       [
        62.74,
        6.8
       ],
       [
        62.02,
        7.65
       ],
       [
        61.9,
        8.82
       ],
       [
        62.8,
        8.71
       ],
       [
        62.86,
        9.46
       ],
       [
        63.52,
        9.56
       ],
       [
        63.46,
        9.88
       ],
       [
        62.2,
        11.37
       ],
       [
        62.02,
        11.26
       ],
       [
        62.08,
        10.1
       ],
       [
        61.42,
        10.1
       ],
       [
        61.42,
        10.84
       ],
       [
        61.18,
        10.84
       ],
       [
        61.12,
        10.31
       ],
       [
        61.3,
        10.2
       ],
       [
        61.3,
        9.03
       ],
       [
        60.83,
        9.03
       ],
       [
        59.51,
        10.2
       ],
       [
        59.45,
        11.05
       ],
       [
        59.27,
        10.95
       ],
       [
        59.27,
        10.41
       ],
       [
        59.09,
        10.41
       ],
       [
        59.03,
        10.1
       ],
       [
        58.67,
        10.1
       ],
       [
        58.61,
        9.67
       ],
       [
        58.19,
        9.56
       ],
       [
        58.25,
        9.14
       ],
       [
        58.61,
        8.93
       ],
       [
        58.97,
        8.08
       ],
       [
        59.45,
        7.55
       ],
       [
        60.17,
        7.44
       ],
       [
        60.17,
        7.01
       ],
       [
        60.59,
        6.38
       ],
       [
        61.18,
        6.27
       ],
       [
        61.24,
        5.42
       ],
       [
        62.5,
        5.53
       ],
       [
        62.86,
        4.99
       ],
       [
        63.7,
        4.89
       ],
       [
        64.11,
        3.83
       ],
       [
        64.41,
        3.72
       ],
       [
        65.37,
        4.04
       ],
       [
        65.37,
        2.44
       ]
      ]
     ]
    },
    {
     "id": "rome",
     "naam": "Rome",
     "vensterTitel": "Rome en de keizer",
     "kleur": "#D9534F",
     "label": [
      61.57,
      35.29
     ],
     "tekst": "De keizer in Rome was nu Claudius. Herodes Agrippa was al koning, maar Claudius gaf hem er ook Judea en Samaria bij. In zijn tijd kwam er een grote hongersnood, en de christenen in Antiochië stuurden hulp naar de gelovigen in Judea.",
     "bijbelplaats": "Handelingen 11:28-30",
     "woordenboek": "Keizer",
     "vlakken": [
      [
       [
        57.66,
        25.08
       ],
       [
        57.66,
        25.82
       ],
       [
        57.89,
        26.14
       ],
       [
        58.37,
        27.42
       ],
       [
        58.43,
        28.06
       ],
       [
        58.61,
        28.27
       ],
       [
        58.31,
        30.61
       ],
       [
        57.78,
        31.77
       ],
       [
        57.36,
        32.2
       ],
       [
        56.88,
        32.31
       ],
       [
        56.82,
        31.03
       ],
       [
        56.16,
        30.92
       ],
       [
        56.16,
        32.31
       ],
       [
        55.98,
        32.41
       ],
       [
        55.26,
        31.77
       ],
       [
        54.96,
        31.03
       ],
       [
        54.96,
        30.61
       ],
       [
        54.31,
        30.71
       ],
       [
        54.19,
        31.46
       ],
       [
        54.25,
        34.01
       ],
       [
        54.37,
        34.11
       ],
       [
        54.55,
        36.77
       ],
       [
        54.19,
        37.09
       ],
       [
        54.19,
        38.15
       ],
       [
        54.49,
        38.68
       ],
       [
        54.55,
        39.32
       ],
       [
        54.37,
        39.64
       ],
       [
        54.37,
        40.6
       ],
       [
        54.13,
        41.34
       ],
       [
        54.13,
        42.08
       ],
       [
        54.67,
        42.51
       ],
       [
        58.37,
        43.89
       ],
       [
        61.06,
        49.95
       ],
       [
        61.42,
        49.95
       ],
       [
        67.64,
        43.15
       ],
       [
        67.64,
        42.61
       ],
       [
        64.0,
        25.08
       ]
      ],
      [
       [
        51.85,
        0.0
       ],
       [
        49.52,
        0.0
       ],
       [
        49.22,
        0.64
       ],
       [
        48.44,
        1.49
       ],
       [
        48.39,
        2.34
       ],
       [
        47.85,
        3.51
       ],
       [
        47.85,
        5.21
       ],
       [
        47.49,
        6.27
       ],
       [
        47.49,
        7.23
       ],
       [
        46.77,
        8.4
       ],
       [
        46.77,
        9.25
       ],
       [
        47.01,
        9.56
       ],
       [
        46.89,
        10.95
       ],
       [
        46.65,
        11.37
       ],
       [
        46.47,
        12.43
       ],
       [
        46.17,
        12.54
       ],
       [
        45.93,
        13.71
       ],
       [
        45.28,
        14.13
       ],
       [
        44.92,
        14.98
       ],
       [
        44.98,
        16.15
       ],
       [
        44.68,
        16.68
       ],
       [
        44.74,
        17.85
       ],
       [
        44.38,
        18.92
       ],
       [
        44.08,
        23.06
       ],
       [
        43.24,
        24.87
       ],
       [
        43.0,
        25.82
       ],
       [
        41.99,
        25.61
       ],
       [
        41.75,
        26.14
       ],
       [
        41.63,
        30.29
       ],
       [
        42.46,
        30.5
       ],
       [
        43.36,
        32.62
       ],
       [
        43.42,
        33.05
       ],
       [
        43.18,
        33.9
       ],
       [
        43.24,
        34.54
       ],
       [
        45.69,
        35.18
       ],
       [
        45.33,
        27.21
       ],
       [
        46.41,
        19.66
       ],
       [
        49.04,
        15.62
       ],
       [
        51.85,
        13.71
       ]
      ]
     ]
    }
   ]
  }
 ]
};
