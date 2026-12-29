# Berry

A sarcastic penguin for your Windows desktop. It sips mango juice, does what you say, tells you to touch grass, and sometimes storms off.

## Install

1. Install [Node.js](https://nodejs.org) (LTS version).
2. Download or clone this repo.
3. Double-click `setup.cmd` once.
4. Double-click `start.cmd`. On the first run it asks before downloading its hearing and voice models (about 180 MB).

## Use

- **Click** Berry or press **Ctrl+0**, then speak. It stops listening when you pause.
- When Berry has stormed off, click the tray icon or press the shortcut to call it back.
- Press **Ctrl+1** to type a command instead.
- **Drag** it to move it. **Right-click** it to type a command, open settings or hide it. To close it completely, use **Quit** in Settings.

| Say | What happens |
|---|---|
| "Let's get the work mode on" | Opens everything in your Work mode routine |
| "Open Figma", "open Chrome in the background" | Opens an app or site |
| "Close Spotify", "close Chrome and Figma" | Closes the app. If you have unsaved work, the app still asks you first |
| "Play Blinding Lights by The Weeknd", "pause", "next song" | Controls Spotify |
| "Who is Virat Kohli?", "how tall is Mount Everest?" | Opens the Google results |
| "Search for cheap flights to Goa" | Opens Google results |
| "Search YouTube for lo-fi beats" | Opens YouTube results |
| "Text Mom I'll be late" | Types the message in WhatsApp. You press Send |
| "Set a timer for ten minutes", "remind me to call Raj in an hour" | Timers and reminders |
| "Remind me to pay rent on 5 January at 10 am" | Reminds you then, even after a restart |
| "What's on my schedule?", "what do I have tomorrow?", "cancel the rent reminder" | Your upcoming reminders |
| "Do I have any reminders?", "delete a reminder", "delete the second one" | Lists them with numbers and asks before deleting. "Open my reminders" shows them all in Settings |
| "Clear your cache" | Asks first, then deletes his saved voice lines and temporary files. He also offers once they pass 100 MB |
| "Add a dentist visit to Google, Friday at 4", "add that to Google" | Opens Google Calendar with it filled in. You press Save. Reminders stay with Berry unless you say Google |
| "Volume 40", "mute", "take a screenshot", "lock my PC" | PC controls |
| "I have so much work", "we got the client", "you're fired" | Berry reacts |
| "Leave", "go away", "hide", "get off my screen" | Berry walks off and stays hidden until you press Ctrl+0 |
| "I was kidding, go away", "ugh, fine, open Figma" | Finds the order inside the sentence |
| "You're useless", "I'm smarter than you" | Argues back, and listens for your answer |
| "Roast me" | You asked for it |

## Berry's Loft, the live wallpaper

Needs the free [Lively Wallpaper](https://www.rocksdanister.com/lively) app.

1. In Settings > Room, press **Save wallpaper**. Each PC needs its own copy, because the file holds a private key.
2. Drag the zip from Downloads onto the Lively window and pick **Berry's Loft**.

Berry moves in whenever the desktop is showing and walks on top of your apps otherwise. The light follows your clock: golden at sunset, dark at night with the lamps on. Click the window to pick a time of day yourself. Also try the curtains, lamps, computer, speakers, easel, drinks cabinet, sofa, the Staff only door and Berry.

## Connect Spotify (Premium)

1. In the [Spotify dashboard](https://developer.spotify.com/dashboard), create an app with **Web API** ticked.
2. Add the redirect URI `http://127.0.0.1:8888/callback`.
3. Paste the **Client ID** in Settings > Spotify and press Connect. The Client Secret is never needed.

## Privacy

- The microphone is on only while Berry is listening, and speech is processed on your PC.
- Settings, contacts and the encrypted Spotify sign-in are kept in `%APPDATA%\desktop-pet`, not in this repo.

## Change it

- `src/personality.js`: everything it says
- `src/commands.js`: what it understands
- `src/actions.js`: what it does
- `src/ui/penguin.js`: how it looks and moves
- `src/life.js`: when it nags you or walks off
- `room/`: the loft. Run `npm run room` after changing it

Run the tests with `npm test`.

## Credits

Voice: [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0). Hearing: [Whisper](https://github.com/openai/whisper) (MIT). 3D: [three.js](https://threejs.org) (MIT).
