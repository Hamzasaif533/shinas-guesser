# Shinas guesser · خمّن شناص

**[Play it now](https://hamzasaif533.github.io/shinas-guesser/)** · **[العب الآن](https://hamzasaif533.github.io/shinas-guesser/)**

You're dropped on a real street in Shinas, Oman. Look around in 360°, drive along the road, then pin where you started on the satellite map.

![A street beside Shinas Fort in 360°, with the satellite map in the corner](images/play.jpg)

| Choose a level | See how close you were | Final score |
| --- | --- | --- |
| ![Home screen](images/home.jpg) | ![Round result on the satellite map](images/result.jpg) | ![Final score with all five rounds](images/final.jpg) |

It works in Arabic and English, on computers and phones:

<img src="images/phone-arabic.jpg" alt="The game in Arabic on a phone" width="480">

## How it works

- **Rounds:** 5 a game, picked from 54 places around town.
- **Levels:** Explore has no time limit, Standard gives 2 minutes a round, and Expert gives 40 seconds with no place names.
- **Scoring:** up to 5,000 points a round. Within 25 m is a perfect score; points drop as you get further away.
- **Daily challenge:** the same 5 places for everyone, changing at midnight Oman time. One try a day, on Standard rules.
- **Challenge codes:** the 5 characters at the end of a game give a friend the same places and level. A link ending in `#` and a code, such as `#K7QF2`, opens with the code filled in.
- **Leaderboard and averages:** saved in the browser on that device only.
- **Keyboard:** M opens the map. On the map, arrows move, + and - zoom, Enter drops the pin, and Enter again guesses.

## Run it yourself

Download the folder and double-click `index.html`. There is nothing to install or build. It needs an internet connection, because the 360° views come live from Google Street View and the satellite map from Esri. If the satellite pictures can't load, a drawn map shows instead.

| File | What to change there |
| --- | --- |
| `spots.js` | The places. The note at the top says how to add more. |
| `text.js` | All wording, in English and Arabic. |
| `map-data.js` | Place names on the map (`labels`) and the drawn backup map. |

## Credits

- 360° views: Google Street View, shown with Google's standard "Embed a map" frame. Google's label, logo and controls must stay visible.
- Satellite pictures: Esri, Vantor, Earthstar Geographics.
- Place names and drawn map: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL).

The credit line on the map must stay. The screenshots above contain imagery from these owners. Fan-made, not affiliated with Google or Esri.
