import type { Exercise } from '../types/gym';

/**
 * 29 native FERRO / Kinesis Lab exercises (Block A: 14 bodyweight, resistance band,
 * dumbbell & gym staples; Block B: 15 dedicated Kinesis Lab biomechanics variants).
 *
 * Every exercise has a 1-to-1 dedicated 3D pose solver in `exercisePoseSolver.ts`,
 * strict `gym.ts` typing, complete Italian technical sheets, real common mistakes,
 * and custom tempo profiles where slow eccentrics or peak pauses are prescribed.
 */
export const KINESIS_NATIVE_EXERCISES: Exercise[] = [
  // =========================================================================
  // BLOCCO A: 14 NUOVI ESERCIZI (CORPO LIBERO, ELASTICI, MANUBRI, PALESTRA)
  // =========================================================================
  {
    id: 'ex_bw_split_squat_statico',
    sourcePoseId: 'ex_bw_split_squat_statico',
    embedAvailable: true,
    name: 'Split Squat Statico a Corpo Libero',
    primaryMuscle: 'Quadricipiti',
    secondaryMuscles: ['Glutei'],
    movementPattern: 'Accosciata (Knee-Dominant)',
    equipment: 'Corpo Libero',
    resistanceProfile: 'allungamento',
    videoUrl: '',
    techniqueSetup:
      'Posizione divaricata sagittale con entrambi i piedi stabilmente appoggiati a terra (piede anteriore piatto, tallone posteriore sollevato sull’avampiede), bacino in linea frontale e busto quasi verticale con mani sui fianchi.',
    techniqueExecution:
      'Scendi verticalmente portando il ginocchio posteriore a sfiorare il pavimento mentre il ginocchio anteriore avanza in linea con le dita del piede. Spingi attraverso l’intera pianta del piede anteriore per risalire senza estendere bruscamente l’anca.',
    techniqueCues:
      'Discesa verticale e controllata sul posto; mantieni il 75-80% del peso sulla gamba anteriore per massimizzare il lavoro del quadricipite in allungamento.',
    commonMistakes: [
      {
        mistake: 'Camminare o spostare il baricentro eccessivamente all’indietro sulla gamba posteriore',
        fix: 'Mantieni il carico centrato sulla gamba anteriore lasciando il piede posteriore come semplice stabilizzatore di equilibrio.',
      },
      {
        mistake: 'Valgismo del ginocchio anteriore o tallone anteriore che si solleva',
        fix: 'Spingi il ginocchio in linea con il secondo dito e mantieni il tallone anteriore saldamente ancorato al pavimento.',
      },
    ],
  },
  {
    id: 'ex_bw_squat_tempo',
    sourcePoseId: 'ex_bw_squat_tempo',
    embedAvailable: true,
    name: 'Squat a Corpo Libero con Eccentrica Lenta 4s',
    primaryMuscle: 'Quadricipiti',
    secondaryMuscles: ['Glutei'],
    movementPattern: 'Accosciata (Knee-Dominant)',
    equipment: 'Corpo Libero',
    resistanceProfile: 'allungamento',
    videoUrl: '',
    techniqueSetup:
      'Piedi leggermente oltre la larghezza delle spalle con punte extraruotate di 15°-25°, braccia tese in avanti all’altezza delle spalle per controbilanciare il baricentro, core attivo e colonna neutra.',
    techniqueExecution:
      'Inizia sbloccando simultaneamente ginocchia e anche con una discesa lentissima e controllata di 4 secondi fino a superare il parallelo. Esegui un breve fermo pulito in buca senza rimbalzare, poi risali con spinta decisa mantenendo le ginocchia allineate.',
    techniqueCues:
      'Conta mentalmente 4 secondi reali di eccentrica; usa le braccia protese in avanti per restare più verticale e caricare profondamente i quadricipiti.',
    commonMistakes: [
      {
        mistake: 'Accelerare negli ultimi 20 cm di discesa e rimbalzare sui tendini in buca',
        fix: 'Mantieni velocità costante fino al punto più basso e inserisci una pausa controllata prima di invertire la spinta.',
      },
      {
        mistake: 'Retroversione marcata del bacino (butt wink) e perdita della curva lombare',
        fix: 'Limita la profondità al tuo range attivo di mobilità d’anca e caviglia mantenendo il petto aperto.',
      },
    ],
    defaultOverridePatch: {
      tempo: {
        eccentricSec: 4.0,
        bottomPauseSec: 0.6,
        concentricSec: 1.2,
        topPauseSec: 0.4,
      },
    },
  },
  {
    id: 'ex_bw_affondo_indietro_gluteo',
    sourcePoseId: 'ex_bw_affondo_indietro_gluteo',
    embedAvailable: true,
    name: 'Affondo Indietro a Corpo Libero (Focus Glutei)',
    primaryMuscle: 'Glutei',
    secondaryMuscles: ['Quadricipiti'],
    movementPattern: 'Accosciata (Knee-Dominant)',
    equipment: 'Corpo Libero',
    resistanceProfile: 'allungamento',
    videoUrl: '',
    techniqueSetup:
      'In piedi con i piedi larghezza bacino, core compatto e braccia morbide lungo i fianchi o davanti al busto. Prepara un passo lungo all’indietro mantenendo le due corsie dei piedi parallele.',
    techniqueExecution:
      'Porta una gamba lontano indietro appoggiando l’avampiede e inclina il busto di circa 15° in avanti a schiena neutra, mantenendo la tibia anteriore quasi verticale. Scendi fino al massimo allungamento del gluteo anteriore, poi spingi dal tallone e mesopiede per rientrare in stazione eretta.',
    techniqueCues:
      'Passo lungo + tibia anteriore verticale + leggera inclinazione del busto massimizzano la flessione d’anca e il reclutamento del grande gluteo.',
    commonMistakes: [
      {
        mistake: 'Passo troppo corto con ginocchio anteriore molto avanzato e busto verticale',
        fix: 'Allunga il passo indietro e inclina il tronco di ~15° per spostare la leva meccanica dal quadricipite al gluteo.',
      },
      {
        mistake: 'Spingere con la gamba posteriore invece di tirare/spingere con il gluteo anteriore',
        fix: 'Mantieni il piede posteriore leggero e concentrati sullo spingere il pavimento via con il tallone della gamba davanti.',
      },
    ],
  },
  {
    id: 'ex_bw_hamstring_walkout',
    sourcePoseId: 'ex_bw_hamstring_walkout',
    embedAvailable: true,
    name: 'Hamstring Walkout a Terra',
    primaryMuscle: 'Femorali',
    secondaryMuscles: ['Glutei'],
    movementPattern: "Cerniera d'Anca (Hip Hinge)",
    equipment: 'Corpo Libero',
    resistanceProfile: 'allungamento',
    videoUrl: '',
    techniqueSetup:
      'Disteso supino su tappetino, ginocchia piegate a ~90° con appoggio sui soli talloni (punte sollevate in dorsiflessione), braccia lungo i fianchi a palmi a terra e bacino sollevato in ponte glutei.',
    techniqueExecution:
      'Mantenendo i glutei sollevati e il bacino perfettamente orizzontale, esegui piccoli passi alternati in avanti con i talloni fino a raggiungere una quasi completa estensione delle ginocchia (~155°). Inverti il percorso con passi brevi e controllati fino a tornare sotto le ginocchia.',
    techniqueCues:
      'Tensione continua sugli ischiocrurali sotto allungamento eccentrico; non lasciare mai cadere il bacino verso il tappetino durante l’avanzamento.',
    commonMistakes: [
      {
        mistake: 'Abbassare il bacino a terra o inarcare la zona lombare man mano che i piedi si allontanano',
        fix: 'Mantieni una leggera retroversione del bacino con addome contratto e limita l’avanzamento al punto in cui il ponte resta alto.',
      },
      {
        mistake: 'Fare passi troppo lunghi e frettolosi perdendo il controllo dei femorali',
        fix: 'Esegui micro-passi controllati di 6-8 cm appoggiando sempre prima il tallone con punta rivolta verso l’alto.',
      },
    ],
  },
  {
    id: 'ex_band_lying_leg_curl',
    sourcePoseId: 'ex_band_lying_leg_curl',
    embedAvailable: true,
    name: 'Leg Curl Prono con Elastico',
    primaryMuscle: 'Femorali',
    secondaryMuscles: [],
    movementPattern: 'Isolamento Monoarticolare',
    equipment: 'Corpo Libero',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'Fissa un elastico ad anello a un ancoraggio basso dietro i piedi e avvolgilo saldamente attorno alle caviglie. Sdraiati prono su tappetino con busto disteso, fronte o mento appoggiato sulle mani e bacino ben premuto a terra.',
    techniqueExecution:
      'Partendo con le gambe tese sotto leggera pre-tensione dell’elastico, fletti le ginocchia portando i talloni verso i glutei con un movimento fluido. Mantieni 1 secondo di picco dove la tensione elastica è massima e ritorna lentamente in estensione.',
    techniqueCues:
      'Schiaccia il pube e le creste iliache contro il tappetino per tutto il movimento: ogni sollevamento del bacino scarica i femorali.',
    commonMistakes: [
      {
        mistake: 'Sollevare i fianchi dal tappetino e iperestendere la bassa schiena al picco',
        fix: 'Contrai glutei e addome in retroversione mantenendo le anche incollate al pavimento.',
      },
      {
        mistake: 'Lasciare tornare di scatto i piedi trascinati dal ritorno elastico della banda',
        fix: 'Frena attivamente l’eccentrica per 2-3 secondi fino a quasi estensione senza perdere tensione sull’elastico.',
      },
    ],
  },
  {
    id: 'ex_band_seated_row',
    sourcePoseId: 'ex_band_seated_row',
    embedAvailable: true,
    name: 'Rematore Seduto con Elastico',
    primaryMuscle: 'Dorsali',
    secondaryMuscles: ['Centro Schiena & Trapezio', 'Bicipiti', 'Deltoidi Posteriori'],
    movementPattern: 'Tirata Orizzontale',
    equipment: 'Corpo Libero',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'Seduto a terra con gambe distese in avanti (ginocchia leggermente morbide), avvolgi saldamente l’elastico attorno alla pianta dei piedi. Afferra i capi della banda con presa neutra, colonna eretta e sguardo dritto in linea con il rachide.',
    techniqueExecution:
      'Avvia la tirata deprimendo e retraendo le scapole, portando i gomiti rasenti ai fianchi verso il basso-indietro fino a portare le mani vicino ai fianchi/basso addome. Mantieni 1 secondo di picco scapolare e rilascia in modo controllato.',
    techniqueCues:
      'La resistenza progressiva dell’elastico premia il picco di contrazione: tieni il collo neutro e non oscillare il busto indietro per rubare ROM.',
    commonMistakes: [
      {
        mistake: 'Incurvare la schiena e chiudere le spalle in avanti in fase di rilascio',
        fix: 'Mantieni lo sterno alto e il tratto lombare neutro per tutta la durata della serie.',
      },
      {
        mistake: 'Alzare i gomiti e contrarre il trapezio superiore verso le orecchie',
        fix: 'Spingi le spalle in basso lontano dalle orecchie e guida i gomiti verso le tasche dei pantaloni.',
      },
    ],
  },
  {
    id: 'ex_band_overhead_press',
    sourcePoseId: 'ex_band_overhead_press',
    embedAvailable: true,
    name: 'Overhead Press con Elastico',
    primaryMuscle: 'Deltoidi Anteriori',
    secondaryMuscles: ['Deltoidi Laterali', 'Tricipiti'],
    movementPattern: 'Spinta Verticale',
    equipment: 'Corpo Libero',
    resistanceProfile: 'allungamento',
    videoUrl: '',
    techniqueSetup:
      'In piedi con entrambi i piedi saldamente posizionati sopra l’elastico (larghezza spalle), impugna il ramo superiore all’altezza delle clavicole con gomiti leggermente avanti sul piano scapolare e core serrato.',
    techniqueExecution:
      'Spingi verticalmente le mani sopra la testa estendendo i gomiti contro la resistenza crescente dell’elastico, portando le braccia in linea con le orecchie a chiusura. Controlla lentamente la discesa fino al livello delle spalle.',
    techniqueCues:
      'Glutei e addome contratti impediscono l’iperestensione lombare mentre l’elastico aumenta la trazione verso l’alto.',
    commonMistakes: [
      {
        mistake: 'Inarcare eccessivamente la zona lombare per compensare la durezza dell’elastico in alto',
        fix: 'Blocca la gabbia toracica verso il bacino e contrai i glutei prima di ogni spinta.',
      },
      {
        mistake: 'Spingere le mani troppo in avanti invece che verticalmente sopra la linea delle spalle',
        fix: 'Arretra leggermente il mento durante il passaggio e chiudi la spinta con bicipiti vicini alle orecchie.',
      },
    ],
  },
  {
    id: 'ex_band_pull_apart',
    sourcePoseId: 'ex_band_pull_apart',
    embedAvailable: true,
    name: 'Band Pull-Apart (Deltoidi Posteriori)',
    primaryMuscle: 'Deltoidi Posteriori',
    secondaryMuscles: ['Centro Schiena & Trapezio'],
    movementPattern: 'Abduzione / Rotazione Spalla',
    equipment: 'Corpo Libero',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'In stazione eretta con piedi larghezza bacino, afferra l’elastico davanti a te a larghezza spalle con braccia tese all’altezza dello sterno/spalle e gomiti solo leggermente morbidi.',
    techniqueExecution:
      'Esegui una pura abduzione orizzontale aprendo le braccia verso l’esterno fino a portare l’elastico a sfiorare il petto con le scapole addotte. Sosta 1 secondo in massima apertura e richiudi lentamente senza perdere completamente tensione.',
    techniqueCues:
      'Tieni le spalle depresse e guida il movimento dal dorso delle mani pensando di allungare le braccia lateralmente.',
    commonMistakes: [
      {
        mistake: 'Piegare i gomiti trasformando il pull-apart in una tirata di tricipiti/bicipiti',
        fix: 'Mantieni un angolo fisso ai gomiti (quasi estesi) dall’inizio alla fine della ripetizione.',
      },
      {
        mistake: 'Alzare le spalle verso le orecchie e iperestendere il tratto lombare in apertura',
        fix: 'Deprimi le scapole e mantieni il core contratto senza spingere le coste in fuori.',
      },
    ],
  },
  {
    id: 'ex_bw_australian_row_supina',
    sourcePoseId: 'ex_bw_australian_row_supina',
    embedAvailable: true,
    name: 'Australian Row Presa Supina Stretta (Focus Bicipiti)',
    primaryMuscle: 'Bicipiti',
    secondaryMuscles: ['Dorsali'],
    movementPattern: 'Tirata Orizzontale',
    equipment: 'Corpo Libero',
    resistanceProfile: 'allungamento',
    videoUrl: '',
    techniqueSetup:
      'Posizionati sotto una sbarra bassa (circa 95-100 cm) con corpo teso e allineato dai talloni alle spalle, afferrando la sbarra con presa supina stretta (larghezza spalle o leggermente inferiore) e braccia distese.',
    techniqueExecution:
      'Mantenendo glutei e core rigidi in plank supino, fletti energicamente i gomiti tenendoli stretti vicino al busto per portare il petto/sterno verso la sbarra con forte enfasi sulla flessione del gomito. Scendi in 2-3 secondi fino alla completa estensione delle braccia.',
    techniqueCues:
      'La presa supina stretta allinea l’avambraccio per massimizzare il braccio di leva del bicipite brachiale lungo tutto l’arco.',
    commonMistakes: [
      {
        mistake: 'Lasciare cadere il bacino verso terra o spingere i fianchi in alto per aiutarsi a salire',
        fix: 'Mantieni una linea rigida caviglia-ginocchio-anca-spalla contraendo glutei e addome.',
      },
      {
        mistake: 'Iperestendere il collo protendendo il mento verso la sbarra',
        fix: 'Tieni il capo neutro in linea con la colonna e porta lo sterno, non il mento, verso la sbarra.',
      },
    ],
  },
  {
    id: 'ex_bw_single_leg_calf_raise',
    sourcePoseId: 'ex_bw_single_leg_calf_raise',
    embedAvailable: true,
    name: 'Calf Raise Unilaterale su Gradino (Stretch Completo)',
    primaryMuscle: 'Polpacci',
    secondaryMuscles: [],
    movementPattern: 'Isolamento Monoarticolare',
    equipment: 'Corpo Libero',
    resistanceProfile: 'allungamento',
    videoUrl: '',
    techniqueSetup:
      'Posiziona l’avampiede della gamba lavorante sul bordo di un gradino o rialzo stabile, solleva l’altro piede dietro la caviglia e usa una mano su un supporto solo per l’equilibrio, ginocchio lavorante disteso.',
    techniqueExecution:
      'Scendi lentamente in massima dorsiflessione lasciando affondare il tallone sotto il livello del gradino e mantieni 1 secondo di pausa piena in allungamento per azzerare il riflesso elastico del tendine d’Achille. Spingi poi in piena flessione plantare salendo sull’alluce.',
    techniqueCues:
      'Il secondo di fermo in massimo stiramento in basso è la chiave ipertrofica per il gastrocnemio.',
    commonMistakes: [
      {
        mistake: 'Rimbalzare rapidamente in basso sfruttando l’elasticità del tendine d’Achille',
        fix: 'Esegui un fermo netto di 1 secondo in massima dorsiflessione prima di risalire.',
      },
      {
        mistake: 'Piegare il ginocchio durante la spinta o scaricare peso sul braccio d’appoggio',
        fix: 'Mantieni il ginocchio esteso e sfiora il supporto solo con le dita per l’equilibrio.',
      },
    ],
    defaultOverridePatch: {
      tempo: {
        eccentricSec: 2.5,
        bottomPauseSec: 1.0,
        concentricSec: 1.0,
        topPauseSec: 0.6,
      },
    },
  },
  {
    id: 'ex_db_seated_calf_raise',
    sourcePoseId: 'ex_db_seated_calf_raise',
    embedAvailable: true,
    name: 'Calf Raise Seduto con Manubri (Pausa 2s)',
    primaryMuscle: 'Polpacci',
    secondaryMuscles: [],
    movementPattern: 'Isolamento Monoarticolare',
    equipment: 'Manubri',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'Seduto su una panca piana con busto eretto e ginocchia piegate a ~90°, appoggia entrambi gli avampiedi su un rialzo stabile e posiziona due manubri verticalmente sopra la parte distale delle cosce subito dietro le ginocchia.',
    techniqueExecution:
      'Abbassa lentamente i talloni oltre il bordo del rialzo per allungare il soleo, quindi spingi energicamente sugli avampiedi fino alla massima flessione plantare mantenendo una pausa isometrica netta di 2 secondi al picco.',
    techniqueCues:
      'Ginocchio flesso a 90° isola selettivamente il soleo; i 2 secondi al picco eliminano ogni inerzia.',
    commonMistakes: [
      {
        mistake: 'Appoggiare i manubri troppo vicino ai fianchi riducendo il carico sulla caviglia',
        fix: 'Posiziona i manubri direttamente sopra le ginocchia lungo la verticale della tibia.',
      },
      {
        mistake: 'Tagliare il picco di salita senza completare la flessione plantare e la pausa di 2s',
        fix: 'Sali fino al massimo arco articolare sull’avampiede e conta 2 secondi reali prima di scendere.',
      },
    ],
    defaultOverridePatch: {
      tempo: {
        eccentricSec: 2.4,
        bottomPauseSec: 0.5,
        concentricSec: 1.0,
        topPauseSec: 2.0,
      },
    },
  },
  {
    id: 'ex_bw_spanish_squat_tke',
    sourcePoseId: 'ex_bw_spanish_squat_tke',
    embedAvailable: true,
    name: 'Estensione Terminale Ginocchio / Spanish Squat Isometrico',
    primaryMuscle: 'Quadricipiti',
    secondaryMuscles: [],
    movementPattern: 'Accosciata (Knee-Dominant)',
    equipment: 'Corpo Libero',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'Fissa una banda elastica pesante a un ancoraggio rigido davanti a te all’altezza del ginocchio e infilala dietro il cavo popliteo di entrambe le gambe, indietreggiando finché la banda è ben tesa.',
    techniqueExecution:
      'Siediti all’indietro mantenendo le tibie perfettamente verticali e il busto eretto grazie al supporto della banda dietro le ginocchia, quindi estendi con decisione le ginocchia contro la trazione elastica schiacciando al massimo i quadricipiti in chiusura (pausa isometrica 1-2s).',
    techniqueCues:
      'Tibia verticale + estensione terminale attiva del ginocchio contro la fascia generano uno stimolo enorme sul vasto mediale con stress articolare controllato.',
    commonMistakes: [
      {
        mistake: 'Lasciare crollare il busto in avanti invece di sedersi indietro contro l’elastico',
        fix: 'Affidati alla tensione della fascia dietro le ginocchia e mantieni il tronco eretto con le braccia avanti.',
      },
      {
        mistake: 'Non completare la contrazione finale di quadricipite negli ultimi 20° di estensione',
        fix: 'Estendi completamente il ginocchio spingendo il cavo popliteo contro la banda e mantieni 1.5s di picco.',
      },
    ],
    defaultOverridePatch: {
      tempo: {
        eccentricSec: 2.4,
        bottomPauseSec: 0.6,
        concentricSec: 1.0,
        topPauseSec: 1.5,
      },
    },
  },
  {
    id: 'ex_db_hamstring_bridge',
    sourcePoseId: 'ex_db_hamstring_bridge',
    embedAvailable: true,
    name: 'Bridge Femorali con Manubrio e Talloni Lontani',
    primaryMuscle: 'Femorali',
    secondaryMuscles: ['Glutei'],
    movementPattern: "Cerniera d'Anca (Hip Hinge)",
    equipment: 'Manubri',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'Supino su tappetino, posiziona i talloni lontani dai glutei con ginocchia piegate intorno a ~115°-120° e punte sollevate. Appoggia un manubrio trasversalmente sulla piega del bacino tenendolo fermo con entrambe le mani.',
    techniqueExecution:
      'Spingi i talloni nel pavimento tirandoli isometricamente verso di te per estendere le anche fino a formare una linea dritta tra ginocchia, bacino e spalle. Mantieni 1.5s di contrazione al picco e scendi lentamente controllando i femorali.',
    techniqueCues:
      'La maggiore distanza dei talloni sposta drasticamente il carico dai glutei agli ischiocrurali; immagina di voler trascinare i talloni verso i fianchi.',
    commonMistakes: [
      {
        mistake: 'Tenere i talloni troppo vicini ai glutei trasformando il bridge in un semplice ponte glutei',
        fix: 'Allontana i piedi finché l’angolo del ginocchio supera i 110°-115° mantenendo le punte sollevate.',
      },
      {
        mistake: 'Iperestendere la zona lombare in alto invece di estendere l’anca',
        fix: 'Mantieni le coste basse e il bacino in lieve retroversione fermandoti quando femori e busto sono allineati.',
      },
    ],
    defaultOverridePatch: {
      tempo: {
        eccentricSec: 2.4,
        bottomPauseSec: 0.4,
        concentricSec: 1.0,
        topPauseSec: 1.5,
      },
    },
  },
  {
    id: 'ex_leg_press_45_calf_raise',
    sourcePoseId: 'ex_leg_press_45_calf_raise',
    embedAvailable: true,
    name: 'Calf Raise alla Leg Press 45° (Pausa 2s)',
    primaryMuscle: 'Polpacci',
    secondaryMuscles: [],
    movementPattern: 'Isolamento Monoarticolare',
    equipment: 'Macchina Isotonica',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'Seduto nella Leg Press 45° con schiena e bacino ben aderenti allo schienale, sblocca la slitta e posiziona solo gli avampiedi sul bordo inferiore della pedana lasciando i talloni liberi. Mantieni le ginocchia stabili con un micro-piegamento protettivo di ~5°-10°.',
    techniqueExecution:
      'Controlla la discesa della slitta lasciando flettere le caviglie in piena dorsiflessione, poi spingi la pedana esclusivamente tramite la flessione plantare delle caviglie fino al picco e mantieni una pausa isometrica di 2 secondi.',
    techniqueCues:
      'Ginocchia immobili e mai bloccate in iperestensione: tutto il movimento avviene esclusivamente sull’articolazione tibio-tarsica.',
    commonMistakes: [
      {
        mistake: 'Piegare ed estendere le ginocchia per spingere la slitta con i quadricipiti',
        fix: 'Blocca l’angolo delle ginocchia a ~5°-10° di micro-flessione e muovi solo le caviglie.',
      },
      {
        mistake: 'Appoggiare i piedi troppo in alto sulla pedana riducendo l’escursione della caviglia',
        fix: 'Posiziona solo i metatarsi sul margine inferiore garantendo aderenza sicura e pieno stretch dei talloni.',
      },
    ],
    defaultOverridePatch: {
      tempo: {
        eccentricSec: 2.4,
        bottomPauseSec: 0.5,
        concentricSec: 1.0,
        topPauseSec: 2.0,
      },
    },
  },

  // =========================================================================
  // BLOCCO B: 15 NUOVI ESERCIZI KINESIS LAB
  // =========================================================================
  {
    id: 'ex_calf_raise_peak_pause',
    sourcePoseId: 'ex_calf_raise_peak_pause',
    embedAvailable: true,
    name: 'Calf Raise in Piedi con Contrazione di Picco 2s',
    primaryMuscle: 'Polpacci',
    secondaryMuscles: [],
    movementPattern: 'Isolamento Monoarticolare',
    equipment: 'Corpo Libero',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'In piedi con entrambi gli avampiedi appoggiati stabilmente su un rialzo (calf block), talloni liberi oltre il bordo, ginocchia distese e postura eretta con core attivo.',
    techniqueExecution:
      'Scendi lentamente fino a portare i talloni in pieno allungamento sotto il piano del rialzo, poi spingi con forza sull’avampiede fino alla massima altezza raggiungibile e blocca la contrazione di picco per 2 secondi completi prima di scendere.',
    techniqueCues:
      'Pausa rigida di 2 secondi al punto più alto spingendo uniformemente su alluce e secondo metatarso senza ruotare la caviglia verso l’esterno.',
    commonMistakes: [
      {
        mistake: 'Cedere lateralmente sul bordo esterno del piede (supinazione della caviglia) al picco',
        fix: 'Distribuisci la spinta sul primo e secondo metatarso mantenendo le caviglie verticali.',
      },
      {
        mistake: 'Eseguire ripetizioni corte e veloci senza attendere i 2 secondi in cima',
        fix: 'Completa il pieno ROM dal massimo stretch al massimo picco e conta 2 secondi fermi in alto.',
      },
    ],
    defaultOverridePatch: {
      tempo: {
        eccentricSec: 2.4,
        bottomPauseSec: 0.5,
        concentricSec: 1.0,
        topPauseSec: 2.0,
      },
    },
  },
  {
    id: 'ex_bw_pike_pushup',
    sourcePoseId: 'ex_bw_pike_pushup',
    embedAvailable: true,
    name: 'Pike Push-Up (Spinte Verticali a Corpo Libero)',
    primaryMuscle: 'Deltoidi Anteriori',
    secondaryMuscles: ['Deltoidi Laterali', 'Tricipiti'],
    movementPattern: 'Spinta Verticale',
    equipment: 'Corpo Libero',
    resistanceProfile: 'allungamento',
    videoUrl: '',
    techniqueSetup:
      'Mani a terra poco più larghe delle spalle e bacino spinto molto in alto formando una V rovesciata (pike) con gambe quasi tese e busto inclinato ripidamente verso il pavimento.',
    techniqueExecution:
      'Piega i gomiti verso dietro-esterno (circa 45°) portando la sommità della testa avanti rispetto alla linea delle mani fino a sfiorare il pavimento, formando un triangolo tra capo e mani. Spingi energicamente per tornare alla posizione a V rovesciata.',
    techniqueCues:
      'Più il bacino è alto sopra le spalle, più la traiettoria si avvicina a una vera spinta verticale per i deltoidi anteriori.',
    commonMistakes: [
      {
        mistake: 'Scendere con la testa esattamente in linea tra le mani aprendo i gomiti a 90°',
        fix: 'Proietta la testa leggermente avanti rispetto alle mani creando un tripode e tieni i gomiti a ~45°.',
      },
      {
        mistake: 'Abbassare il bacino trasformando il movimento in un normale piegamento orizzontale',
        fix: 'Mantieni i fianchi alti sopra il busto per tutta la serie camminando leggermente avanti con i piedi.',
      },
    ],
  },
  {
    id: 'ex_band_lateral_raise',
    sourcePoseId: 'ex_band_lateral_raise',
    embedAvailable: true,
    name: 'Alzate Laterali con Elastico',
    primaryMuscle: 'Deltoidi Laterali',
    secondaryMuscles: [],
    movementPattern: 'Abduzione / Rotazione Spalla',
    equipment: 'Corpo Libero',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'In piedi con i piedi saldamente posizionati al centro della banda elastica, impugna le estremità ai lati delle cosce con spalle depresse, petto aperto e gomiti leggermente piegati (~15°).',
    techniqueExecution:
      'Abduci le braccia lateralmente sul piano scapolare (circa 15°-20° avanti rispetto al piano frontale) fino a portare i polsi all’altezza delle spalle. Mantieni un istante di picco dove l’elastico oppone la massima tensione e controlla la discesa.',
    techniqueCues:
      'Pensa di spingere le mani lontano verso le pareti laterali invece di tirarle verso il soffitto: questo disattiva il trapezio superiore.',
    commonMistakes: [
      {
        mistake: 'Scrollare le spalle verso le orecchie man mano che la tensione dell’elastico cresce',
        fix: 'Mantieni le scapole depresse per tutta l’alzata e usa una resistenza elastica che permetta controllo pulito.',
      },
      {
        mistake: 'Oscillare con la schiena per slanciare le braccia in alto',
        fix: 'Blocca il bacino con glutei e core attivi ed esegui un’alzata fluida senza slanci.',
      },
    ],
  },
  {
    id: 'ex_bw_chinup_bicipiti',
    sourcePoseId: 'ex_bw_chinup_bicipiti',
    embedAvailable: true,
    name: 'Chin-Up Presa Stretta Supina (Focus Bicipiti)',
    primaryMuscle: 'Bicipiti',
    secondaryMuscles: ['Dorsali'],
    movementPattern: 'Tirata Verticale',
    equipment: 'Corpo Libero',
    resistanceProfile: 'allungamento',
    videoUrl: '',
    techniqueSetup:
      'Sospeso alla sbarra con presa supina stretta (palmi rivolti verso di te, mani più vicine della larghezza delle spalle), braccia distese in attivo controllo scapolare e gambe unite leggermente avanti in hollow body.',
    techniqueExecution:
      'Avvia la trazione deprimendo le scapole e flettendo potentemente i gomiti tenendoli davanti al busto fino a portare il mento oltre la sbarra con massima contrazione dei bicipiti. Controlla l’eccentrica per 2-3 secondi fino alla completa estensione.',
    techniqueCues:
      'Presa stretta supina + gomiti chiusi davanti al tronco massimizzano la leva meccanica del bicipite brachiale in tutto il ROM.',
    commonMistakes: [
      {
        mistake: 'Fermarsi a metà discesa evitando l’allungamento completo dei bicipiti in basso',
        fix: 'Scendi fino a estendere quasi completamente i gomiti prima di iniziare la ripetizione successiva.',
      },
      {
        mistake: 'Dondolare le gambe (kipping) o iperestendere il collo per superare la sbarra',
        fix: 'Mantieni il corpo compatto in hollow body e chiudi la tirata portando la parte alta del petto verso la sbarra.',
      },
    ],
  },
  {
    id: 'ex_band_biceps_curl',
    sourcePoseId: 'ex_band_biceps_curl',
    embedAvailable: true,
    name: 'Curl Bicipiti con Elastico',
    primaryMuscle: 'Bicipiti',
    secondaryMuscles: [],
    movementPattern: 'Flessione / Estensione Gomito',
    equipment: 'Corpo Libero',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'In piedi con entrambi i piedi sopra la fascia elastica (più allarghi i piedi, maggiore è la tensione iniziale), impugna la banda con presa supina, gomiti stabili ai fianchi e busto eretto.',
    techniqueExecution:
      'Fletti esclusivamente i gomiti portando i polsi verso le spalle contro la resistenza crescente dell’elastico. Mantieni 1 secondo di forte spremitura al picco superiore e frena lentamente l’eccentrica tornando in estensione.',
    techniqueCues:
      'La curva ascendente dell’elastico carica al massimo la fase finale di accorciamento del bicipite: non spostare i gomiti in avanti.',
    commonMistakes: [
      {
        mistake: 'Portare i gomiti molto avanti e slanciare la zona lombare in chiusura',
        fix: 'Tieni gli omeri ancorati vicino alle coste e il bacino fermo con core contratto.',
      },
      {
        mistake: 'Flettere i polsi verso l’interno scaricando la tensione sugli avambracci',
        fix: 'Mantieni i polsi neutri e allineati con l’avambraccio per tutta la durata del curl.',
      },
    ],
  },
  {
    id: 'ex_bw_squeeze_pushup',
    sourcePoseId: 'ex_bw_squeeze_pushup',
    embedAvailable: true,
    name: 'Squeeze Push-Up (Adduzione Petto in Chiusura)',
    primaryMuscle: 'Petto',
    secondaryMuscles: ['Tricipiti', 'Deltoidi Anteriori'],
    movementPattern: 'Spinta Orizzontale',
    equipment: 'Corpo Libero',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'Posizione di piegamento a terra in plank rigido con mani leggermente più strette rispetto al push-up classico (poco dentro la linea delle spalle), dita ruotate leggermente verso l’interno, glutei e addome contratti.',
    techniqueExecution:
      'Scendi in modo controllato con i gomiti a ~40° fino a sfiorare il pavimento con lo sterno. Spingi fino alla completa estensione e in cima applica una forte adduzione isometrica (come a voler spingere e schiacciare le mani una verso l’altra sul pavimento) per 1 secondo di picco pettorale.',
    techniqueCues:
      'La spinta convergente isometrica delle mani contro l’attrito del pavimento trasforma il push-up in un esercizio ad altissima attivazione del gran pettorale in chiusura.',
    commonMistakes: [
      {
        mistake: 'Lasciare cedere il bacino verso terra o aprire troppo i gomiti a 90°',
        fix: 'Mantieni una linea rigida caviglia-anca-spalla e tieni i gomiti controllati a ~40°.',
      },
      {
        mistake: 'Ripartire subito senza eseguire l’adduzione isometrica di picco in alto',
        fix: 'In chiusura protraendo leggermente le scapole spingi le mani una verso l’altra per 1 secondo netto.',
      },
    ],
    defaultOverridePatch: {
      tempo: {
        eccentricSec: 2.6,
        bottomPauseSec: 0.4,
        concentricSec: 1.0,
        topPauseSec: 1.2,
      },
    },
  },
  {
    id: 'ex_bw_sliding_leg_curl',
    sourcePoseId: 'ex_bw_sliding_leg_curl',
    embedAvailable: true,
    name: 'Sliding Leg Curl a Terra',
    primaryMuscle: 'Femorali',
    secondaryMuscles: ['Glutei'],
    movementPattern: 'Isolamento Monoarticolare',
    equipment: 'Corpo Libero',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'Disteso supino con i talloni appoggiati su slider/calze su superficie scorrevole, braccia lungo i fianchi con palmi a terra per stabilizzare le spalle e bacino sollevato dal pavimento.',
    techniqueExecution:
      'Partendo con le gambe quasi distese e i fianchi sollevati, fai scivolare fluidamente i talloni verso i glutei flettendo le ginocchia mentre il bacino sale in linea con spalle e ginocchia. Riestendi poi lentamente le gambe in 2-3 secondi senza mai poggiare i glutei a terra.',
    techniqueCues:
      'Combinazione simultanea di estensione d’anca e flessione di ginocchio per uno stimolo completo su tutto il complesso ischiocrurale.',
    commonMistakes: [
      {
        mistake: 'Lasciare cadere i fianchi sul pavimento durante la fase di estensione delle gambe',
        fix: 'Tieni glutei e addome sempre attivi mantenendo il bacino sospeso anche vicino all’estensione.',
      },
      {
        mistake: 'Inarcare eccessivamente la zona lombare invece di flettere profondamente le ginocchia',
        fix: 'Conserva una leggera retroversione pelvica e concentrati sul tirare i talloni sotto le ginocchia.',
      },
    ],
  },
  {
    id: 'ex_bw_bulgarian_split_squat',
    sourcePoseId: 'ex_bw_bulgarian_split_squat',
    embedAvailable: true,
    name: 'Bulgarian Split Squat Corpo Libero (Focus Glutei)',
    primaryMuscle: 'Glutei',
    secondaryMuscles: ['Quadricipiti'],
    movementPattern: 'Accosciata (Knee-Dominant)',
    equipment: 'Corpo Libero',
    resistanceProfile: 'allungamento',
    videoUrl: '',
    techniqueSetup:
      'In piedi davanti a una panca piana, appoggia il dorso del piede posteriore sulla panca e avanza il piede anteriore a distanza ampia. Mani sui fianchi o davanti al petto per equilibrio, busto inclinato di ~15°-18° in avanti.',
    techniqueExecution:
      'Scendi portando il bacino leggermente indietro e verso il basso mantenendo la tibia anteriore quasi verticale fino a percepire il pieno stiramento del grande gluteo anteriore. Spingi dal tallone e mesopiede anteriore per risalire con controllo.',
    techniqueCues:
      'Inclinazione controllata del tronco e passo lungo enfatizzano l’allungamento del gluteo senza bisogno di sovraccarichi esterni.',
    commonMistakes: [
      {
        mistake: 'Stare troppo vicini alla panca trasformando il movimento in un affondo esclusivamente quad-dominant',
        fix: 'Avanza il piede anteriore finché in buca la tibia resta quasi perpendicolare al suolo.',
      },
      {
        mistake: 'Inarcare la bassa schiena per eccessiva tensione sul flessore dell’anca posteriore',
        fix: 'Usa una panca non troppo alta, mantieni il core serrato e inclina leggermente il busto in avanti.',
      },
    ],
  },
  {
    id: 'ex_band_leg_extension',
    sourcePoseId: 'ex_band_leg_extension',
    embedAvailable: true,
    name: 'Estensione Ginocchio Seduto con Elastico',
    primaryMuscle: 'Quadricipiti',
    secondaryMuscles: [],
    movementPattern: 'Isolamento Monoarticolare',
    equipment: 'Corpo Libero',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'Seduto sul bordo di una panca stabile con cosce ben appoggiate e mani che afferrano i lati della seduta. Fissa un elastico alla gamba posteriore della panca e passalo davanti a entrambe le caviglie.',
    techniqueExecution:
      'Partendo con le ginocchia piegate a ~90° sotto leggera tensione, estendi completamente le ginocchia spingendo le caviglie in avanti contro la trazione progressiva della banda. Mantieni 1 secondo di forte picco isometrico sui quadricipiti e rientra lentamente.',
    techniqueCues:
      'Perfetto isolamento del quadricipite in accorciamento: evita di inclinarti indietro col busto quando la tensione elastica sale.',
    commonMistakes: [
      {
        mistake: 'Dondolare il busto indietro e sollevare le cosce dalla panca per estendere le gambe',
        fix: 'Afferra saldamente la seduta e mantieni il retro delle cosce incollato alla panca.',
      },
      {
        mistake: 'Fermarsi prima della completa estensione perdendo la zona di massima tensione dell’elastico',
        fix: 'Estendi fino al blocco controllato del ginocchio mantenendo 1 secondo di picco.',
      },
    ],
  },
  {
    id: 'ex_db_leg_extension',
    sourcePoseId: 'ex_db_leg_extension',
    embedAvailable: true,
    name: 'Leg Extension con Manubrio su Panca',
    primaryMuscle: 'Quadricipiti',
    secondaryMuscles: [],
    movementPattern: 'Isolamento Monoarticolare',
    equipment: 'Manubri',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'Seduto sul bordo anteriore di una panca piana, afferra saldamente i lati della panca con le mani e stringi un singolo manubrio tra gli archi plantari/caviglie mantenendo i piedi in leggera dorsiflessione per bloccarlo in sicurezza.',
    techniqueExecution:
      'Con le cosce ferme sulla panca e busto leggermente reclinato indietro per stabilità, estendi fluidamente entrambe le ginocchia sollevando il manubrio fino alla completa estensione orizzontale. Trattieni 1 secondo al picco e scendi lentamente senza far toccare il manubrio a terra.',
    techniqueCues:
      'Tieni le punte dei piedi tirate verso le tibie per incastrare saldamente il manubrio e massimizzare la contrazione in cima.',
    commonMistakes: [
      {
        mistake: 'Slanciare il manubrio di scatto con le anche sollevando le cosce dalla seduta',
        fix: 'Usa un carico gestibile, tieni le cosce ancorate alla panca ed esegui un movimento puro di ginocchio.',
      },
      {
        mistake: 'Rilassare i piedi facendo scivolare il manubrio durante la discesa',
        fix: 'Mantieni dorsiflessione costante e pressione mediale delle piante sul disco del manubrio.',
      },
    ],
  },
  {
    id: 'ex_db_lying_leg_curl',
    sourcePoseId: 'ex_db_lying_leg_curl',
    embedAvailable: true,
    name: 'Leg Curl Prono con Manubrio su Panca',
    primaryMuscle: 'Femorali',
    secondaryMuscles: [],
    movementPattern: 'Isolamento Monoarticolare',
    equipment: 'Manubri',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'Sdraiato prono su una panca piana con le ginocchia appena oltre il bordo anteriore, afferra saldamente la panca davanti a te con entrambe le mani e blocca un manubrio verticalmente tra le piante dei piedi.',
    techniqueExecution:
      'Partendo con le gambe quasi distese (non oltre il punto in cui il manubrio resta saldo), fletti le ginocchia portando il manubrio verso i glutei fino a superare i 90° di flessione. Scendi poi lentamente in 2-3 secondi mantenendo costante tensione sui femorali.',
    techniqueCues:
      'Spingi il bacino contro la panca per tutta la serie: non lasciare sollevare i fianchi quando fletti le ginocchia.',
    commonMistakes: [
      {
        mistake: 'Sollevare il bacino dalla panca e iperestendere la zona lombare in salita',
        fix: 'Contrai addome e glutei mantenendo le anche premute sul cuscino per tutto il movimento.',
      },
      {
        mistake: 'Portare il manubrio troppo oltre la verticale perdendo completamente gravità sui femorali',
        fix: 'Fermati poco prima che le tibie superino la perpendicolare dove la tensione sui femorali è ancora viva.',
      },
    ],
  },
  {
    id: 'ex_band_triceps_pushdown',
    sourcePoseId: 'ex_band_triceps_pushdown',
    embedAvailable: true,
    name: 'Estensioni Tricipiti con Elastico',
    primaryMuscle: 'Tricipiti',
    secondaryMuscles: [],
    movementPattern: 'Flessione / Estensione Gomito',
    equipment: 'Corpo Libero',
    resistanceProfile: 'accorciamento',
    videoUrl: '',
    techniqueSetup:
      'Fissa un elastico a un ancoraggio alto (sbarra o sommità della porta), posizionati di fronte con busto leggermente inclinato in avanti (~10°), afferra i due capi della banda con presa neutra e blocca i gomiti incollati ai fianchi.',
    techniqueExecution:
      'Estendi completamente i gomiti verso il basso-esterno aprendo leggermente le mani ai lati delle cosce in chiusura per massimizzare il picco sui tricipiti contro la resistenza massima dell’elastico. Ritorna lentamente controllando fino a poco oltre i 90° di flessione.',
    techniqueCues:
      'Omeri immobili come cardini saldati alle coste: solo gli avambracci ruotano attorno ai gomiti.',
    commonMistakes: [
      {
        mistake: 'Spostare i gomiti avanti e indietro trasformando l’estensione in una spinta di spalla/dorsale',
        fix: 'Fissa i gomiti vicino ai fianchi e riduci la tensione iniziale dell’elastico se serve.',
      },
      {
        mistake: 'Non estendere completamente i gomiti in basso per la durezza finale della banda',
        fix: 'Scegli una tensione elastica che ti permetta un lockout pieno con 1 secondo di contrazione.',
      },
    ],
  },
  {
    id: 'ex_abs_bench_stretch_crunch',
    sourcePoseId: 'ex_abs_bench_stretch_crunch',
    embedAvailable: true,
    name: 'Crunch in Estensione Completa su Panca/Fitball',
    primaryMuscle: 'Addome & Core',
    secondaryMuscles: [],
    movementPattern: 'Stabilizzazione Core',
    equipment: 'Corpo Libero',
    resistanceProfile: 'allungamento',
    videoUrl: '',
    techniqueSetup:
      'Posizionati supino su una panca piana (o supporto lombare) con il sacro e la parte bassa della schiena sostenuti dal cuscino, piedi saldi a terra e parte alta del dorso libera di estendersi oltre il punto di fulcro. Mani leggere alle tempie con gomiti aperti.',
    techniqueExecution:
      'Inizia in piena estensione toracica lasciando aprire la gabbia toracica per allungare profondamente il retto dell’addome. Espirando, esegui una vera flessione spinale arrotolando lo sterno verso il pube senza tirare il collo, poi riapriti lentamente fino all’estensione completa.',
    techniqueCues:
      'Sfruttare l’arco in estensione oltre lo 0° aumenta drasticamente il ROM attivo e lo stimolo ipertrofico del retto addominale.',
    commonMistakes: [
      {
        mistake: 'Tirare la testa in avanti con le mani flettendo la cervicale anziché la colonna toracica',
        fix: 'Sfiora solo le tempie con le dita e guida il movimento avvicinando le coste inferiori al bacino.',
      },
      {
        mistake: 'Slanciare il busto in un sit-up completo lavorando di flessori dell’anca',
        fix: 'Mantieni i fianchi stabili sul supporto e concentra il movimento nella flessione a C del rachide.',
      },
    ],
  },
  {
    id: 'ex_abs_dragon_flag_eccentric',
    sourcePoseId: 'ex_abs_dragon_flag_eccentric',
    embedAvailable: true,
    name: 'Dragon Flag Facilitato / Eccentrica Controllata 4s',
    primaryMuscle: 'Addome & Core',
    secondaryMuscles: [],
    movementPattern: 'Stabilizzazione Core',
    equipment: 'Corpo Libero',
    resistanceProfile: 'allungamento',
    videoUrl: '',
    techniqueSetup:
      'Sdraiato supino su una panca piana, afferra saldamente i bordi laterali della panca dietro la testa per creare un ancoraggio rigido con le spalle e le scapole come unico punto di appoggio.',
    techniqueExecution:
      'Porta il corpo in alto quasi verticale (facilitato con una leggera flessione delle ginocchia se necessario), blocca il bacino in retroversione con glutei serrati e scendi lentissimamente in 4 secondi mantenendo spalle-bacino-cosce come una singola tavola rigida fino a sfiorare la panca, poi risali con controllo.',
    techniqueCues:
      'Eccentrica lentissima di 4 secondi in massima leva anti-estensione: non spezzare mai la linea a livello dei fianchi.',
    commonMistakes: [
      {
        mistake: 'Spezzare il corpo sui fianchi lasciando cadere prima la bassa schiena sulla panca',
        fix: 'Contrai glutei e addome in retroversione (hollow body) e piega leggermente le ginocchia per accorciare la leva se necessario.',
      },
      {
        mistake: 'Appoggiare il peso sul collo invece che sulle scapole e parte alta del dorso',
        fix: 'Tira forte con le braccia sui bordi della panca e mantieni il fulcro sulle scapole con capo neutro.',
      },
    ],
    defaultOverridePatch: {
      tempo: {
        eccentricSec: 4.0,
        bottomPauseSec: 0.4,
        concentricSec: 1.4,
        topPauseSec: 0.4,
      },
    },
  },
  {
    id: 'ex_abs_cable_stretch_crunch',
    sourcePoseId: 'ex_abs_cable_stretch_crunch',
    embedAvailable: true,
    name: 'Crunch ai Cavi Alti in Estensione Toracica',
    primaryMuscle: 'Addome & Core',
    secondaryMuscles: [],
    movementPattern: 'Stabilizzazione Core',
    equipment: 'Cavi',
    resistanceProfile: 'allungamento',
    videoUrl: '',
    techniqueSetup:
      'In ginocchio di fronte alla torre del cavo alto con la corda impugnata saldamente ai lati delle tempie/orecchie, glutei stabili e bacino bloccato. Parti aprendo bene il petto in chiara estensione toracica controllata sotto il carico del cavo.',
    techniqueExecution:
      'Dal pieno allungamento toracico iniziale, espira e arrotola la colonna vertebrale portando lo sterno e le coste verso il pube in una profonda flessione a C mentre le anche restano ferme. Ritorna lentamente in estensione toracica aprendo il petto senza perdere tensione sul cavo.',
    techniqueCues:
      'Il fulcro è la colonna, non le anche: ogni ripetizione nasce dall’estensione toracica e si chiude in una C profonda con il bacino immobile.',
    commonMistakes: [
      {
        mistake: 'Sedersi indietro sui talloni e flettere le anche mantenendo la schiena dritta',
        fix: 'Blocca l’angolo delle anche e concentrati esclusivamente sull’arrotolare lo sterno verso l’ombelico.',
      },
      {
        mistake: 'Tirare la corda verso il basso con braccia e dorsali invece di flettere il busto',
        fix: 'Incolla le mani ai lati del capo come se fossero saldate e muovi la corda solo attraverso la flessione spinale.',
      },
    ],
  },
];
