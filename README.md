# ⚔️ Board Battles

A beautiful, strategic 4-player board game played on an 8x8 grid. Players flip binary coins, strategically unlock colored pawns (Red, Blue, Green, Yellow), and navigate through concentric rings into the central assembly area—dodging deadly electric traps and battling their opponents along the way!

## 🌟 Features

- **Binary Coin Flipping**: Flip 3 coins to determine your move distance and randomly unlock the specific higher-tier pawns.
- **Priority Combat**: Same-colored pawns fight when they land on the same square! The arriving pawn kills the existing pawn and sends it back to the base. Higher rarity pawns kill lower rarity pawns (`Red > Blue > Green > Yellow`).
- **Special Zones**: Look out for neon-glowing tiles!
  - ⚡ **Red Lightning (Kill Zones)**: Instantly traps and kills your pawn.
  - ✨ **Orange Sparkles (Revival)**: Revives absolutely all of your player's dead pawns!
  - 👑 **Win Assembly**: The center 2x2 grid where pawns must end their journey.
- **Cinematic Experience**: Features block-by-block movement animations, a pulsing aura for the active player's house, and dramatic 5-second popups whenever a combat/trap elimination occurs.
- **Responsive UI**: A modern, dark, glassmorphic UI matching the aesthetic of a premium dark-wood and neon tabletop game.
- **Audio Hook System**: Easily drag-and-drop your own `.mp3` files to enable full game audio.

## 📜 How to Play

1. **The Goal**: Be the first player to safely navigate all 4 of your unique colored pawns (Red, Blue, Green, Yellow) to the central Win Blocks.
2. **Turn Order**: Green Base (P1) -> Yellow Base (P2) -> Blue Base (P3) -> Red Base (P4). 
3. **Unlocking**: Yellow pawns are free to move. You must roll exact binary combinations to unlock the others: `100` (Red), `010` (Blue), and `001` (Green).
4. **Movement**: Your pawns will travel precisely the number of steps rolled in an anti-clockwise spiral towards the center!

## 🎧 Custom Audio

The game natively supports custom SFX. Simply download your audio files and place them in the same folder with these exact names:
- `background.mp3` : Looping background track.
- `flip.wav` : Plays when flipping the coins.
- `move.mp3` : Plays for each block hopped during movement.
- `unlock.mp3` : Plays when unleashing a locked pawn.
- `kill.mpeg` : Plays when successfully eliminating an opponent's pawn.
- `trap.mpeg` : Plays when a pawn hits a trap/kill block.
- `pawnwin.mp3` : Plays when a single pawn enters the central grid.
- `win.mp3` : Plays when a player achieves victory!

## 🚀 Running Locally

**Browser (Web Build)**
You can play the game instantly in any modern browser by hosting it locally (to bypass CORS restrictions for the audio files).
1. Open a terminal in the folder.
2. Run a simple python server: `python -m http.server 8080`
3. Open `http://localhost:8080` in your web browser.

## 📦 Building a Desktop (.EXE) App

The repository comes pre-configured with an `Electron` environment wrapper so you can play it perfectly offline as a native Windows Game!

**Prerequisites:** Ensure you have [Node.js](https://nodejs.org/) installed on your computer.

1. Open your terminal in this directory.
2. Install the necessary build tools:
   ```bash
   npm install
   ```
3. Generate the executable:
   ```bash
   npm run build
   ```
4. A new folder named `dist` will be created containing `BoardBattles.exe`. Double click it to play without needing a browser!
