# Ferro Motion

Generatore open source di esercizi e animazioni 3D biomeccaniche con editor visuale multipunto, personalizzazione anatomica, controllo qualità automatico ed esportazione universale lato browser (MP4 H.264, WebM, GLB animato, JSON, HTML autonomo, WebP, PNG trasparente e pacchetti ZIP con `manifest.json`).

## Caratteristiche principali

- **223 esercizi predefiniti** con curve multipunto calibrate e sistema anti-compenetrazione per bilancieri, manubri, panche, macchinari e cavi.
- **Editor biomeccanico visuale** con curve multipunto (iniziale, centrale, finale), timeline dei fotogrammi chiave, 4 fasi di tempo e generazione rapida di varianti.
- **Personalizzazione anatomica** (modello maschile/femminile, altezza, proporzioni femore/tibia/omero/avambraccio, modalità écorché/scheletro/semplificata/raggi X e trasparenze selettive).
- **100% nel browser**: nessuna registrazione, nessun server backend e nessuna dipendenza cloud a pagamento.

## Sviluppo locale

```bash
npm install
npm run dev
```

Build di produzione:

```bash
npm run lint
npm run build
```

## Pubblicazione su GitHub Pages

Il repository include già il workflow automatico `.github/workflows/deploy-pages.yml` e i percorsi relativi (`base: './'`) per funzionare su qualsiasi URL `https://<utente>.github.io/<repo>/`.

1. Fai push del repository su GitHub sul branch `main`.
2. Apri **Settings → Pages → Build and deployment** e seleziona **Source: GitHub Actions**.
3. Al termine dell'azione, Ferro Motion sarà online sull'indirizzo GitHub Pages del repository.

## Licenze e attribuzioni

- **Codice sorgente, motore biomeccanico, attrezzature procedurali, editor ed esportatori:** licenza [MIT](./LICENSE).
- **Modelli anatomici derivati (`public/models/atlas-fast.bin`):** derivati da **BodyParts3D** (© The Database Center for Life Science, DBCLS) e distribuiti sotto licenza [CC BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en). Vedi [`public/models/ATTRIBUTION.md`](./public/models/ATTRIBUTION.md) per i dettagli completi di attribuzione.
