# Sardegna in Fabula

Il Lupus in Fabula delle leggende e tradizioni sarde: un gioco di ruoli segreti da 5 a 24 giocatori, sul browser di telefono e PC. Niente account: si entra con un link, un QR o un codice di sei lettere.

## Provarlo sul computer

```
npm install
npm run dev
```

Apri l'indirizzo `localhost` che compare. Crea un villaggio e usa **Aggiungi un giocatore finto** per giocare anche da solo. Ogni scheda del browser che apre il link conta come un giocatore diverso.

Dal telefono serve un indirizzo `https://`, quindi per giocare con gli altri pubblica il sito.

## Pubblicarlo su GitHub Pages

1. Crea su GitHub un repository vuoto, per esempio `LupusInFabula`.
2. Nella cartella del progetto:
   ```
   git init -b main
   git add -A
   git commit -m "Primo villaggio"
   git remote add origin https://github.com/TUO-NOME/LupusInFabula.git
   git push -u origin main
   ```
3. Su GitHub: Settings > Pages > Deploy from a branch > `main` e cartella `/docs`.

La cartella `docs` è già pronta. Dopo una modifica al codice basta `npm run deploy`.

## Come funziona il collegamento

- La partita vive nel browser di chi crea il villaggio. **Quella pagina deve restare aperta** (meglio un PC, o un telefono con lo schermo acceso). Se si chiude, la partita si ferma e riprende quando si riapre lo stesso link dallo stesso browser.
- I messaggi passano da due server MQTT pubblici e gratuiti, EMQX e HiveMQ. Se uno non risponde si usa l'altro. Sono servizi condivisi, senza garanzie: si possono cambiare in `src/net.js`.
- I messaggi sono cifrati tra ogni giocatore e chi ospita. Chi ospita, però, ha tutta la partita nel proprio browser: con gli strumenti per sviluppatori potrebbe leggere i ruoli.

## File

| File | Contenuto |
| --- | --- |
| `src/roles.js` | Ruoli, poteri e mazzo consigliato |
| `src/engine.js` | Regole della partita |
| `src/net.js` | Stanze, collegamento e cifratura |
| `src/lobby.jsx`, `src/play.jsx`, `src/main.jsx`, `src/ui.jsx` | Schermate |
| `src/voice.js` | Voce narrante |
| `test/engine.test.js` | Prove delle regole (`npm test`) |

Icone di [game-icons.net](https://game-icons.net), licenza CC BY 3.0.
