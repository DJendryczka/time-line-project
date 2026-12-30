# Biblijna oś czasu

Interaktywna oś czasu wydarzeń biblijnych: od stworzenia Adama (4026 p.n.e.) aż do naszych czasów. Projekt w czystym HTML, CSS i JavaScripcie, bez frameworków i bez kroku budowania.

Chronologia według leksykonu *Wnikliwe poznawanie Pism* (Adam 4026 p.n.e., potop 2370 p.n.e.).

## Uruchomienie

Dane są wczytywane przez `fetch`, dlatego strona musi działać przez lokalny serwer. Samo dwukrotne kliknięcie `index.html` nie wystarczy.

- **VS Code:** prawy klik na `index.html` → *Open with Live Server* (port 5502 jest ustawiony w `.vscode/settings.json`)
- **albo w terminalu:** `npx serve .` lub `python -m http.server`

## Struktura

```
index.html          intro z paralaksą, przełącznik języka, kontener osi
style.css           zmienne, fonty, responsywność, wygląd osi
lifespans.js        panel „Kto wtedy żył?” (paski życia Adam–Abraham, licznik roku)
minimap.js          minimapa przy prawej krawędzi (epoki w prawdziwej skali lat)
population.js       widżet „Ludzkości przybywa” (wykres + suwaki)
cosmos.js           animacja kosmosu (cząstki na canvas) sterowana przewijaniem
script.js           wczytuje dane, renderuje oś, języki, paralaksa, kolory epok
data/events.json    epoki i wydarzenia (treść w 5 językach)
data/lifespans.json lata życia z Rdz 5 i 11 dla panelu „Kto wtedy żył?”
data/i18n.json      teksty interfejsu, oznaczenia lat, skróty ksiąg biblijnych
images/time.png     tło intro (kosmos)
images/creation/    obrazy dni 4–6 i Edenu + PROMPTY.md (jak je wygenerować)
```

## Języki

Dostępne są PL, EN, SV, DE i ES. Język wybierasz przyciskami w prawym górnym rogu albo przez `?lang=en` w adresie. Wybór jest zapamiętywany w przeglądarce.

## Dodawanie danych

Wydarzenie w `data/events.json`:

```json
{
  "year": -4026,
  "refs": ["gen 2:7", "gen 2:15"],
  "title":       { "pl": "Stworzenie Adama", "en": "Creation of Adam", "sv": "…", "de": "…", "es": "…" },
  "description": { "pl": "…", "en": "…", "sv": "…", "de": "…", "es": "…" }
}
```

- **`year`:** liczba ujemna to p.n.e., dodatnia n.e. `null` oznacza *czas nieokreślony*. Roku 0 nie ma, a skrypt sam to uwzględnia przy liczeniu różnic.
- **`"qualifier"`:** `"approx"` daje „ok. 4026”, `"before"` „przed 3896”, `"after"` „po 4026”. Starsze `"approx": true` też działa.
- **`"yearRange": [-4026, -3896]`** pokazuje zakres lat zamiast jednego roku.
- **`"backdrop"`** w epoce ustawia rozmyte tło. **`"outroBackdrop"`** w ostatnim wydarzeniu sceny rozmywa jej ostatni obraz i płynnie przechodzi w to tło.
- **`"widget": "population"`** wstawia wykres wzrostu ludzkości. Ustawienia są w `widgetConfig`.
- **`refs`:** kod księgi + werset, np. `"joh 1:1-3"`. Skrót wyświetla się w każdym języku osobno (np. Jn / Joh / Joh / Joh / Jn). Nowe księgi dopisuje się w `data/i18n.json` → `books`.
- **Brak tłumaczenia:** pokaże się wersja polska.
- **Epoka bez dat:** `"start": null, "end": null`. Własny napis zamiast „Czas nieokreślony”: `"rangeLabel"` w epoce i `"dateLabel"` w wydarzeniu (np. „W przyszłości”).
- **`"thread": {"id": "gen315", "step": 3, "note": {…}, "refs": […]}`** dodaje do karty złotą ramkę nitki proroctwa z numerem kroku i przyciskami do poprzedniego/następnego kroku.
- **`"prophecies": [{"ref": "mic 5:2", "written": {"year": -717, "qualifier": "before"}, "text": {…}}]`** dodaje rozwijaną listę „Spełnione proroctwa” z datą zapisania i liczbą lat przed wydarzeniem.
- **`"today"`** jako `year` wydarzenia albo `end` epoki to bieżący rok. `"widget": "today"` pokazuje dzisiejszą datę i liczbę pełnych lat od Adama (nowy rok przybywa 1 października, stała `ADAM_MONTH` w `script.js`).
- **Scena kosmosu:** kolejne wydarzenia z `"scene": "cosmos"` tworzą jedną animowaną scenę. `sceneState` i `stages[].state` wybierają etap animacji: `void`, `quarks`, `hadrons`, `nuclei`, `atoms`, `stars`, `galaxies`, `solar`, `earth`, `day1`–`day6`, `eden`.
- **`"image": "images/creation/day4"`** w wydarzeniu sceny: w tym miejscu zamiast animacji pojawia się obraz. Rozszerzenie można pominąć, wtedy strona próbuje .webp, .jpg i .png.
- Wydarzenia wyświetlają się w kolejności z pliku. Odstęp między datowanymi wydarzeniami rośnie z liczbą lat.

## Plan

- [x] Fundament CSS, intro z paralaksą, dane z 4 epokami, renderowanie osi
- [x] Kolory tła zmieniające się per epoka
- [x] Epoka „Stwarzanie” (przed Adamem, bez dat)
- [x] 5 języków: PL, EN, SV, DE, ES
- [x] Animacja kosmosu: kwarki → atomy → gwiazdy → galaktyki → Układ Słoneczny → Ziemia
- [x] Dni stwarzania i Eden jako dalsze etapy tej samej animacji
- [x] Od 4. dnia przejście z animacji w obrazy (czekają na pliki, patrz `images/creation/PROMPTY.md`)
- [x] Eden przechodzi w rozmyte tło epoki przed potopem
- [x] Bunt w Edenie, Kain i Abel, wykres „Ludzkości przybywa”
- [x] Przyklejony licznik roku i panel „Kto wtedy żył?” (Adam–Abraham)
- [x] Okres sędziów: Otniel, Ehud, Debora, Gedeon, Rut, Jefte, Samson, Samuel
- [x] Karta „Dzisiaj”: bieżąca data i liczba lat od stworzenia Adama
- [x] Minimapa w prawdziwej skali: epoki proporcjonalne do liczby lat, znacznik z rokiem, kliknięcie przenosi do epoki; Stwarzanie i Przyszłość jako rozmyte końce poza skalą
- [x] Oś aż do dziś: królowie, niewola, Jezus, odstępstwo, współcześni Świadkowie Jehowy (dane z raportu 2025 — aktualizować co rok)
- [ ] Sekcja „Czy Ewangelie są wiarygodne?”: Ewangelie jako starożytne biografie, Jezus u Tacyta i Józefa Flawiusza, znaleziska archeologiczne (inskrypcja Piłata, ossuarium Kajfasza, sadzawki Siloam i Betesda), „kryterium kłopotliwości”, uczciwie także argumenty sceptyków; 5 języków
- [x] „Spełnione proroctwo”: przy wydarzeniach z życia Jezusa przycisk pokazujący werset z Pism Hebrajsko-Aramejskich i rok jego zapisania (np. Mi 5:2, Dn 9:25, Iz 53, Ps 22:18, Ps 34:20, Za 11:12, 13, Za 12:10); 5 języków
- [x] Nitka proroctwa z Rdz 3:15 (8 kroków: od Edenu do zmiażdżenia głowy w jeziorze ognia) przez całą oś: Eden (obietnica „potomstwa”) → 33 n.e. (zranienie w piętę) → 1914 (Szatan zrzucony na ziemię) → przyszłość (1000 lat, zmiażdżenie głowy); powiązane wersety: Ps 110:1, Za 9:9, 10, Dn 7:13, 14, Łk 19:11, 12, Rz 16:20, Obj 12:7–12, 20:1–3, 10; 5 języków
- [x] Wydarzenie „Wieża Babel — pomieszanie języków” przy narodzinach Pelega (Rdz 10:25; 11:1–9), z notką: jeden język do Babel, hebrajski jako pierwotny język wg „Wnikliwego poznawania Pism”, najstarsze pismo (Sumer, Egipt) i uczciwie różnice w datowaniu; 5 języków
- [x] Epoka „Przyszłość” wg Objawienia: Armagedon (Obj 16:14, 16; 19:11–21), Szatan uwięziony w otchłani (Obj 20:1–3), 1000-letnie panowanie Chrystusa i zmartwychwstanie (Obj 20:4–6; Dz 24:15; Jn 5:28, 29), przywrócenie raju na ziemi (Iz 65:21–25; Obj 21:3, 4), ostateczna próba po 1000 lat (Obj 20:7–9), Szatan w jeziorze ognia (Obj 20:10), Jezus przekazuje Królestwo Jehowie (1 Kor 15:24–28); bez dat; 5 języków
- [x] Szczegółowy przebieg wielkiego ucisku (8 nowych kart), stan zrozumienia na grudzień 2026. Źródła: „Strażnica” do studium: luty 2026 („pokój i bezpieczeństwo” — przed uciskiem albo po zniszczeniu Babilonu), maj 2024 (możliwość zmiany nastawienia po rozpoczęciu ucisku), wrzesień 2024 (owce i kozy), maj 2020 (Gog = koalicja narodów, orędzie jak grad), wrzesień i październik 2019 (przebieg ucisku, zabranie pomazańców), 15 lipca 2015 (skrócenie dni, znaki). Przy nowym zrozumieniu poprawić `data/events.json`
- [ ] Coroczna aktualizacja liczb z raportu rocznego Świadków Jehowy (ostatnie wydarzenie w `data/events.json`)
