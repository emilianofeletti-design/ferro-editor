import type {
  EquipmentType,
  Exercise,
  MuscleGroup,
  ResistanceProfile,
} from '../types/gym';

export interface GymEngineExerciseSpec {
  id: string;
  name: string;
  gruppo: string;
  sec1: string | null;
  sec2: string | null;
  equipment: string | null;
  machineType: string | null;
  focus: string;
  sourcePoseId: string;
  patch?: Exercise['defaultOverridePatch'];
  embedAvailable?: boolean;
}

/**
 * Authoritative 234-exercise GymEngine master registry (gymengine.exercises.export.v1).
 * Preserves exact GymEngine numeric IDs ("1".."247") and verbatim display names,
 * mapped 1-to-1 onto Ferro's proven 3D biomechanical solver archetypes.
 */
export const GYM_ENGINE_EXERCISE_SPECS: GymEngineExerciseSpec[] = [
  {
    "id": "1",
    "name": "Panca piana bilanciere",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": "Deltoidi ant+lat",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_panca_piana_bil"
  },
  {
    "id": "2",
    "name": "Panca inclinata manubri",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": "Deltoidi ant+lat",
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_spinte_inclinata_man"
  },
  {
    "id": "3",
    "name": "Panca inclinata bilanciere",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": "Deltoidi ant+lat",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_panca_inclinata_bil"
  },
  {
    "id": "4",
    "name": "Croci ai cavi",
    "gruppo": "Petto",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_croci_cavi_medi"
  },
  {
    "id": "5",
    "name": "Lat machine",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_lat_machine_larga"
  },
  {
    "id": "6",
    "name": "Pulley basso",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_pulley_basso_bilaterale"
  },
  {
    "id": "7",
    "name": "Rematore bilanciere",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_rematore_bilanciere"
  },
  {
    "id": "8",
    "name": "Trazioni",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Corpo Libero",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_trazioni_prone"
  },
  {
    "id": "9",
    "name": "Military press",
    "gruppo": "Deltoidi ant+lat",
    "sec1": "Tricipiti",
    "sec2": "Petto",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_military_press_bil"
  },
  {
    "id": "10",
    "name": "Alzate laterali",
    "gruppo": "Deltoidi ant+lat",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_alzate_laterali_man"
  },
  {
    "id": "11",
    "name": "Aperture posteriori",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_alzate_posteriori_90_man"
  },
  {
    "id": "13",
    "name": "Curl bilanciere",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_curl_bilanciere_dritto"
  },
  {
    "id": "14",
    "name": "Curl manubri",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_curl_alternato_man"
  },
  {
    "id": "15",
    "name": "Pushdown cavi",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_pushdown_cavo_barra"
  },
  {
    "id": "17",
    "name": "Squat",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": "Femorali",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_back_squat_bil"
  },
  {
    "id": "18",
    "name": "Leg press quadricipiti",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": "Femorali",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_leg_press_45"
  },
  {
    "id": "19",
    "name": "Hack squat",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": "Femorali",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_hack_squat"
  },
  {
    "id": "20",
    "name": "Affondi quadricipiti",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_affondi_camminati_man"
  },
  {
    "id": "21",
    "name": "Leg extension",
    "gruppo": "Quadricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_leg_extension"
  },
  {
    "id": "22",
    "name": "Stacco rumeno",
    "gruppo": "Glutei",
    "sec1": "Femorali",
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_stacco_rumeno_bil"
  },
  {
    "id": "23",
    "name": "Good morning",
    "gruppo": "Glutei",
    "sec1": "Femorali",
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_good_morning_bil"
  },
  {
    "id": "24",
    "name": "Hip thrust",
    "gruppo": "Glutei",
    "sec1": "Femorali",
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_hip_thrust_bil"
  },
  {
    "id": "25",
    "name": "Squat low bar",
    "gruppo": "Glutei",
    "sec1": "Femorali",
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_back_squat_bil",
    "patch": {
      "torsoLeanOffsetDeg": 5
    }
  },
  {
    "id": "26",
    "name": "Leg press glutei",
    "gruppo": "Glutei",
    "sec1": "Femorali",
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_leg_press_45",
    "patch": {
      "footOffsetX": 0.04
    }
  },
  {
    "id": "27",
    "name": "Affondi glutei",
    "gruppo": "Glutei",
    "sec1": "Quadricipiti",
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_affondi_inversi_man"
  },
  {
    "id": "28",
    "name": "Adductor machine",
    "gruppo": "Adduttori",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_abductor_machine"
  },
  {
    "id": "29",
    "name": "Stacco gambe tese",
    "gruppo": "Femorali",
    "sec1": "Glutei",
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_stacco_gambe_tese_bil"
  },
  {
    "id": "31",
    "name": "Calf in piedi",
    "gruppo": "Polpacci",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_standing_calf_raise"
  },
  {
    "id": "32",
    "name": "Calf seduto",
    "gruppo": "Polpacci",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "smith",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_seated_calf_raise"
  },
  {
    "id": "33",
    "name": "Plank",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_plank_zavorrato"
  },
  {
    "id": "34",
    "name": "Crunch al cavo",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_cable_crunch"
  },
  {
    "id": "35",
    "name": "Leg raise",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_hanging_leg_raise"
  },
  {
    "id": "36",
    "name": "Russian twist",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_russian_twist_kb"
  },
  {
    "id": "37",
    "name": "Ab wheel rollout",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_ab_wheel_rollout"
  },
  {
    "id": "38",
    "name": "Superman",
    "gruppo": "Lombari",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo Libero",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_iperestensioni_inversa_panca"
  },
  {
    "id": "39",
    "name": "Back extension",
    "gruppo": "Lombari",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo Libero",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_back_extension_45"
  },
  {
    "id": "40",
    "name": "Jefferson curl",
    "gruppo": "Lombari",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_rdl_manubri"
  },
  {
    "id": "41",
    "name": "Cyclette",
    "gruppo": "Cardio",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchina",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_cyclette_cardio",
    "embedAvailable": true,
    "patch": {
      "tempo": {
        "eccentricSec": 0.6,
        "bottomPauseSec": 0,
        "concentricSec": 0.6,
        "topPauseSec": 0
      }
    }
  },
  {
    "id": "42",
    "name": "Tappeto",
    "gruppo": "Cardio",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchina",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_tappeto_cardio",
    "embedAvailable": true,
    "patch": {
      "tempo": {
        "eccentricSec": 0.6,
        "bottomPauseSec": 0,
        "concentricSec": 0.6,
        "topPauseSec": 0
      }
    }
  },
  {
    "id": "43",
    "name": "Trazioni presa larga pronata",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_trazioni_prone",
    "patch": {
      "gripWidthDelta": 0.06
    }
  },
  {
    "id": "44",
    "name": "Trazioni presa stretta supinata",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_trazioni_supine_chinup"
  },
  {
    "id": "45",
    "name": "Lat machine presa stretta",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_lat_machine_presa_stretta_v"
  },
  {
    "id": "46",
    "name": "Lat machine presa neutra",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_lat_machine_neutra"
  },
  {
    "id": "47",
    "name": "Rematore manubrio singolo",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_rematore_manubrio_singolo"
  },
  {
    "id": "48",
    "name": "Rematore macchina",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Macchinari",
    "machineType": "lever",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_rematore_chest_supported"
  },
  {
    "id": "49",
    "name": "Rematore presa supinata",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_rematore_supino_bil"
  },
  {
    "id": "50",
    "name": "Chest supported row",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_rematore_manubri_panca"
  },
  {
    "id": "51",
    "name": "T-Bar row",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_tbar_row_bil"
  },
  {
    "id": "52",
    "name": "Pendlay row",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_rematore_pendlay_bil"
  },
  {
    "id": "53",
    "name": "Stacco da terra",
    "gruppo": "Glutei",
    "sec1": "Femorali",
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_stacco_terra_conv"
  },
  {
    "id": "54",
    "name": "Stacco sumo",
    "gruppo": "Glutei",
    "sec1": "Quadricipiti",
    "sec2": "Dorso",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_stacco_sumo_bil"
  },
  {
    "id": "55",
    "name": "Pulley alto cavi",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_rematore_cavo_alto_ginocchia"
  },
  {
    "id": "56",
    "name": "Straight arm pulldown",
    "gruppo": "Dorso",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_pullover_cavo_corda"
  },
  {
    "id": "57",
    "name": "Pullover manubrio",
    "gruppo": "Dorso",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_pullover_manubrio_panca"
  },
  {
    "id": "58",
    "name": "Pullover cavo",
    "gruppo": "Dorso",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_pullover_cavo_corda"
  },
  {
    "id": "59",
    "name": "Rematore cavo unilaterale",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_rematore_cavo_in_piedi_singolo"
  },
  {
    "id": "60",
    "name": "Seated row presa larga",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Macchinari",
    "machineType": "lever",
    "focus": "Neutro",
    "sourcePoseId": "ex_pulley_presa_larga"
  },
  {
    "id": "61",
    "name": "Rack pull",
    "gruppo": "Femorali",
    "sec1": "Glutei",
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_rack_pull_bil"
  },
  {
    "id": "62",
    "name": "Shrug bilanciere",
    "gruppo": "Dorso",
    "sec1": null,
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_scrollate_bilanciere"
  },
  {
    "id": "63",
    "name": "Panca piana manubri",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": "Deltoidi ant+lat",
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_panca_piana_man"
  },
  {
    "id": "64",
    "name": "Panca piana cavi crossover bassi",
    "gruppo": "Petto",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_croci_cavi_bassi_low"
  },
  {
    "id": "65",
    "name": "Panca declinata bilanciere",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_panca_declinata_bil"
  },
  {
    "id": "66",
    "name": "Panca declinata manubri",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_spinte_declinata_man"
  },
  {
    "id": "67",
    "name": "Dip alle parallele",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": "Deltoidi ant+lat",
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_dip_parallele"
  },
  {
    "id": "68",
    "name": "Chest press macchina",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": "Deltoidi ant+lat",
    "equipment": "Macchinari",
    "machineType": "lever",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_chest_press_convergente"
  },
  {
    "id": "69",
    "name": "Chest press inclinata macchina",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": "Deltoidi ant+lat",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_chest_press_inclinata"
  },
  {
    "id": "70",
    "name": "Croci manubri piana",
    "gruppo": "Petto",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_croci_manubri_panca"
  },
  {
    "id": "71",
    "name": "Croci manubri inclinata",
    "gruppo": "Petto",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_croci_manubri_inclinata"
  },
  {
    "id": "72",
    "name": "Croci cavi alti",
    "gruppo": "Petto",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_croci_cavi_bassi"
  },
  {
    "id": "73",
    "name": "Croci cavi bassi",
    "gruppo": "Petto",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_croci_cavi_bassi_low"
  },
  {
    "id": "74",
    "name": "Pec deck macchina",
    "gruppo": "Petto",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_pec_deck_fly"
  },
  {
    "id": "75",
    "name": "Push up",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": "Deltoidi ant+lat",
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_pushup_corpo_libero"
  },
  {
    "id": "76",
    "name": "Push up declinato",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": "Deltoidi ant+lat",
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_pushup_declinati"
  },
  {
    "id": "77",
    "name": "Panca piana bilanciere presa stretta",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": "Deltoidi ant+lat",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_panca_presa_stretta_bil"
  },
  {
    "id": "78",
    "name": "Dip macchina",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "lever",
    "focus": "Neutro",
    "sourcePoseId": "ex_dip_parallele"
  },
  {
    "id": "79",
    "name": "Spinte ai cavi panca 90°",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": "Deltoidi ant+lat",
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_croci_cavo_seduto_petto"
  },
  {
    "id": "80",
    "name": "Chest press convergente in basso",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_chest_press_convergente"
  },
  {
    "id": "81",
    "name": "Arnold press",
    "gruppo": "Deltoidi ant+lat",
    "sec1": "Tricipiti",
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_arnold_press_man"
  },
  {
    "id": "82",
    "name": "Shoulder press manubri",
    "gruppo": "Deltoidi ant+lat",
    "sec1": "Tricipiti",
    "sec2": "Petto",
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_lento_manubri_seduto"
  },
  {
    "id": "83",
    "name": "Shoulder press macchina",
    "gruppo": "Deltoidi ant+lat",
    "sec1": "Tricipiti",
    "sec2": "Petto",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Neutro",
    "sourcePoseId": "ex_shoulder_press_macchina"
  },
  {
    "id": "84",
    "name": "Push press",
    "gruppo": "Deltoidi ant+lat",
    "sec1": "Tricipiti",
    "sec2": "Glutei",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_push_press_bil"
  },
  {
    "id": "85",
    "name": "Alzate laterali cavi",
    "gruppo": "Deltoidi ant+lat",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_alzate_laterali_cavo_incrociato"
  },
  {
    "id": "86",
    "name": "Alzate laterali macchina",
    "gruppo": "Deltoidi ant+lat",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_alzate_laterali_macchina"
  },
  {
    "id": "87",
    "name": "Alzate laterali unilaterali cavo basso",
    "gruppo": "Deltoidi ant+lat",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_alzate_laterali_cavo"
  },
  {
    "id": "88",
    "name": "Alzate frontali bilanciere",
    "gruppo": "Deltoidi ant+lat",
    "sec1": null,
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_alzate_frontali_bilanciere"
  },
  {
    "id": "89",
    "name": "Alzate frontali manubri",
    "gruppo": "Deltoidi ant+lat",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_alzate_frontali_man"
  },
  {
    "id": "90",
    "name": "Alzate frontali cavo basso",
    "gruppo": "Deltoidi ant+lat",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_alzate_frontali_cavo"
  },
  {
    "id": "91",
    "name": "Aperture posteriori macchina",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_reverse_pec_deck"
  },
  {
    "id": "92",
    "name": "Aperture posteriori cavi incrociati",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_alzate_posteriori_cavi"
  },
  {
    "id": "93",
    "name": "Aperture posteriori panca inclinata",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_alzate_posteriori_man_panca"
  },
  {
    "id": "94",
    "name": "Reverse pec deck",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Neutro",
    "sourcePoseId": "ex_reverse_pec_deck"
  },
  {
    "id": "95",
    "name": "Facepull corda",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_face_pull_cavo"
  },
  {
    "id": "96",
    "name": "Upright row bilanciere",
    "gruppo": "Deltoidi ant+lat",
    "sec1": "Deltoidi post",
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_tirate_mento_bilanciere_ez"
  },
  {
    "id": "97",
    "name": "Upright row manubri",
    "gruppo": "Deltoidi ant+lat",
    "sec1": "Deltoidi post",
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_tirate_mento_man"
  },
  {
    "id": "98",
    "name": "Upright row cavo",
    "gruppo": "Deltoidi ant+lat",
    "sec1": "Deltoidi post",
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_tirate_mento_cavo"
  },
  {
    "id": "99",
    "name": "lento avanti Smith machine su panca",
    "gruppo": "Deltoidi ant+lat",
    "sec1": "Tricipiti",
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "smith",
    "focus": "Neutro",
    "sourcePoseId": "ex_shoulder_press_smith"
  },
  {
    "id": "100",
    "name": "Smith panca piana",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": "Deltoidi ant+lat",
    "equipment": "Macchinari",
    "machineType": "smith",
    "focus": "Neutro",
    "sourcePoseId": "ex_panca_piana_smith"
  },
  {
    "id": "101",
    "name": "Smith panca inclinata",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": "Deltoidi ant+lat",
    "equipment": "Macchinari",
    "machineType": "smith",
    "focus": "Allungamento",
    "sourcePoseId": "ex_panca_inclinata_smith"
  },
  {
    "id": "102",
    "name": "Smith panca declinata",
    "gruppo": "Petto",
    "sec1": "Tricipiti",
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "smith",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_panca_declinata_smith"
  },
  {
    "id": "103",
    "name": "Smith bent over row",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Macchinari",
    "machineType": "smith",
    "focus": "Neutro",
    "sourcePoseId": "ex_rematore_smith"
  },
  {
    "id": "104",
    "name": "Curl manubri alternati",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_curl_alternato_man"
  },
  {
    "id": "105",
    "name": "Curl manubri martello",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_hammer_curl_man"
  },
  {
    "id": "106",
    "name": "Curl manubri concentrato",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_curl_concentrato_man"
  },
  {
    "id": "107",
    "name": "Curl bilanciere EZ",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_curl_bilanciere_ez"
  },
  {
    "id": "108",
    "name": "Curl cavo basso",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_curl_cavo_barra_ez"
  },
  {
    "id": "109",
    "name": "Curl cavo alto (spider curl)",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_curl_hercules_cavi"
  },
  {
    "id": "110",
    "name": "Curl cavo unilaterale",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_curl_cavo_basso_singolo"
  },
  {
    "id": "111",
    "name": "Curl panca scott bilanciere",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_curl_panca_scott"
  },
  {
    "id": "112",
    "name": "Curl panca scott EZ",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_curl_panca_scott"
  },
  {
    "id": "113",
    "name": "Curl panca scott manubri",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_preacher_curl_man"
  },
  {
    "id": "114",
    "name": "Curl macchina",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_curl_panca_scott"
  },
  {
    "id": "115",
    "name": "Curl inclinato manubri",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_curl_inclinata_man"
  },
  {
    "id": "116",
    "name": "Curl spider bench",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_spider_curl_man"
  },
  {
    "id": "117",
    "name": "Curl manubri presa prona",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_hammer_curl_man"
  },
  {
    "id": "118",
    "name": "Curl bicipiti macchina unilaterale",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_curl_panca_scott_cavo"
  },
  {
    "id": "119",
    "name": "Curl cavo basso bilaterale",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_curl_cavo_barra_ez"
  },
  {
    "id": "120",
    "name": "Curl cavo basso presa supinata unilaterale",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_curl_cavo_basso_singolo"
  },
  {
    "id": "121",
    "name": "Curl cavo alto bilaterale",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_curl_hercules_cavi"
  },
  {
    "id": "122",
    "name": "Bayesian curl in piedi",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_curl_bayesian_cavo"
  },
  {
    "id": "123",
    "name": "Bayesian curl seduto",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_curl_bayesian_cavo"
  },
  {
    "id": "124",
    "name": "Pushdown cavi presa prona",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_pushdown_cavo_barra"
  },
  {
    "id": "125",
    "name": "Pushdown cavi presa supinata",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_pushdown_presa_inversa_cavo"
  },
  {
    "id": "126",
    "name": "Pushdown cavi unilaterale",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_pushdown_cavo_unilaterale"
  },
  {
    "id": "127",
    "name": "Overhead tricipiti cavo",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_french_press_cavo_overhead"
  },
  {
    "id": "128",
    "name": "Overhead tricipiti manubrio",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_estensioni_tricipiti_man_overhead"
  },
  {
    "id": "129",
    "name": "Overhead tricipiti EZ",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_french_press_inclinata_ez"
  },
  {
    "id": "130",
    "name": "French press bilanciere",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_skullcrusher_ez"
  },
  {
    "id": "131",
    "name": "French press EZ",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_skullcrusher_ez"
  },
  {
    "id": "132",
    "name": "French press manubri",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_skullcrusher_manubri_panca"
  },
  {
    "id": "133",
    "name": "Kickback manubri",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_kickback_manubrio_panca"
  },
  {
    "id": "134",
    "name": "Kickback cavo",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_kickback_cavo_tricipiti"
  },
  {
    "id": "135",
    "name": "Dip tricipiti panca",
    "gruppo": "Tricipiti",
    "sec1": "Deltoidi ant+lat",
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_dip_panca_tricipiti"
  },
  {
    "id": "136",
    "name": "Tricipiti macchina",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Neutro",
    "sourcePoseId": "ex_dip_parallele"
  },
  {
    "id": "137",
    "name": "Close grip bench press",
    "gruppo": "Tricipiti",
    "sec1": "Petto",
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_panca_presa_stretta_bil"
  },
  {
    "id": "138",
    "name": "JM press",
    "gruppo": "Tricipiti",
    "sec1": "Petto",
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_panca_presa_stretta_bil"
  },
  {
    "id": "139",
    "name": "Tricipiti cavo overhead unilaterale",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_estensioni_tricipiti_cavo_sopra_testa_singolo"
  },
  {
    "id": "140",
    "name": "Squat frontale",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": "Femorali",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_front_squat_bil"
  },
  {
    "id": "141",
    "name": "Squat goblet",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": "Femorali",
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_goblet_squat_man"
  },
  {
    "id": "142",
    "name": "Squat bulgaro unilaterale",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_bulgarian_split_squat"
  },
  {
    "id": "143",
    "name": "Sissy squat",
    "gruppo": "Quadricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_sissy_squat_corpo"
  },
  {
    "id": "144",
    "name": "Leg press 45°",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": "Femorali",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Neutro",
    "sourcePoseId": "ex_leg_press_45"
  },
  {
    "id": "145",
    "name": "Step up manubri monolaterale",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_step_up_man"
  },
  {
    "id": "146",
    "name": "Affondi camminati",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_affondi_camminati_man"
  },
  {
    "id": "147",
    "name": "Affondi inversi monolaterali",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_affondi_inversi_man"
  },
  {
    "id": "148",
    "name": "Leg extension unilaterale",
    "gruppo": "Quadricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_leg_extension_unilaterale"
  },
  {
    "id": "149",
    "name": "Leg curl seduto",
    "gruppo": "Femorali",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_seated_leg_curl"
  },
  {
    "id": "150",
    "name": "Leg curl prone",
    "gruppo": "Femorali",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_lying_leg_curl"
  },
  {
    "id": "151",
    "name": "Nordic curl",
    "gruppo": "Femorali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_nordic_hamstring_curl"
  },
  {
    "id": "152",
    "name": "Stacco sumo manubri",
    "gruppo": "Glutei",
    "sec1": "Femorali",
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_stacco_sumo_manubrio"
  },
  {
    "id": "153",
    "name": "Hip thrust manubri",
    "gruppo": "Glutei",
    "sec1": "Femorali",
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_hip_thrust_manubrio"
  },
  {
    "id": "154",
    "name": "Hip thrust macchina",
    "gruppo": "Glutei",
    "sec1": "Femorali",
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "lever",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_hip_thrust_bil"
  },
  {
    "id": "155",
    "name": "Glute kickback cavo",
    "gruppo": "Glutei",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_glute_kickback_cavo"
  },
  {
    "id": "156",
    "name": "Glute kickback macchina",
    "gruppo": "Glutei",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_glute_kickback_cavo"
  },
  {
    "id": "157",
    "name": "Abductor macchina",
    "gruppo": "Glutei",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_abductor_machine"
  },
  {
    "id": "158",
    "name": "Calf in piedi unilaterale",
    "gruppo": "Polpacci",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_single_leg_calf_man"
  },
  {
    "id": "159",
    "name": "Calf macchina verticale",
    "gruppo": "Polpacci",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_standing_calf_raise"
  },
  {
    "id": "160",
    "name": "Leg curl unilaterale prone",
    "gruppo": "Femorali",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_leg_curl_sdraiato_unilaterale"
  },
  {
    "id": "161",
    "name": "Leg curl unilaterale seduto",
    "gruppo": "Femorali",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_leg_curl_seduto_unilaterale"
  },
  {
    "id": "162",
    "name": "Crunch classico",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_crunch_gambe_90_corpo"
  },
  {
    "id": "163",
    "name": "Crunch inverso",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_crunch_inverso_panca"
  },
  {
    "id": "164",
    "name": "Crunch obliquo",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_bicycle_crunch_corpo"
  },
  {
    "id": "165",
    "name": "Crunch cavo alto",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_cable_crunch"
  },
  {
    "id": "166",
    "name": "Hanging leg raise",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_hanging_leg_raise"
  },
  {
    "id": "167",
    "name": "Hanging knee raise",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_hanging_knee_raise_sbarra"
  },
  {
    "id": "168",
    "name": "Leg raise panca",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_crunch_inverso_panca"
  },
  {
    "id": "169",
    "name": "Plank laterale",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_plank_zavorrato"
  },
  {
    "id": "170",
    "name": "Mountain climber",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_mountain_climber_corpo"
  },
  {
    "id": "171",
    "name": "Rollout ruota",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_ab_wheel_rollout"
  },
  {
    "id": "172",
    "name": "Pallof press",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_pallof_press_cavo"
  },
  {
    "id": "173",
    "name": "Cable crunch in ginocchio",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_cable_crunch"
  },
  {
    "id": "174",
    "name": "Sit up",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_crunch_declinata"
  },
  {
    "id": "175",
    "name": "Bicycle crunch",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_bicycle_crunch_corpo"
  },
  {
    "id": "176",
    "name": "Dragon flag",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_v_up_corpo"
  },
  {
    "id": "177",
    "name": "Crunch macchina",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_cable_crunch"
  },
  {
    "id": "178",
    "name": "Crunch panca inclinata",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Corpo libero",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_crunch_declinata"
  },
  {
    "id": "179",
    "name": "lat machine 1 mano",
    "gruppo": "Dorso",
    "sec1": "Deltoidi post",
    "sec2": "Bicipiti",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_lat_machine_unilaterale"
  },
  {
    "id": "180",
    "name": "pulley 1 mano stretta",
    "gruppo": "Dorso",
    "sec1": "Deltoidi post",
    "sec2": "Bicipiti",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_pulley_basso_singolo"
  },
  {
    "id": "181",
    "name": "lat machine larga",
    "gruppo": "Dorso",
    "sec1": "Deltoidi post",
    "sec2": "Bicipiti",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_lat_machine_larga"
  },
  {
    "id": "182",
    "name": "alzate laterali petto in appoggio su panca 75",
    "gruppo": "Deltoidi ant+lat",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_alzate_laterali_inclinata_man"
  },
  {
    "id": "183",
    "name": "curl panca inclinata 45",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_curl_inclinata_man"
  },
  {
    "id": "184",
    "name": "push down corda",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_pushdown_cavo_corda"
  },
  {
    "id": "185",
    "name": "curl bicipiti macchina",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Neutro",
    "sourcePoseId": "ex_curl_panca_scott"
  },
  {
    "id": "186",
    "name": "katana extension",
    "gruppo": "Tricipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_french_press_cavo_overhead"
  },
  {
    "id": "187",
    "name": "leg press unilaterale quad",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": "Femorali",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Neutro",
    "sourcePoseId": "ex_leg_press_monopodalica"
  },
  {
    "id": "188",
    "name": "leg press unilaterale glutei",
    "gruppo": "Glutei",
    "sec1": "Femorali",
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Neutro",
    "sourcePoseId": "ex_leg_press_monopodalica"
  },
  {
    "id": "189",
    "name": "pull down corda",
    "gruppo": "Dorso",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_pullover_cavo_corda"
  },
  {
    "id": "190",
    "name": "Wrist Curl bilanciere",
    "gruppo": "Avambracci",
    "sec1": null,
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_curl_bilanciere_dritto",
    "patch": {
      "romScale": 0.45
    }
  },
  {
    "id": "191",
    "name": "Reverse Curl bilanciere",
    "gruppo": "Avambracci",
    "sec1": "Bicipiti",
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_curl_inverso_bil"
  },
  {
    "id": "192",
    "name": "Abductor machine",
    "gruppo": "Abduttori",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_abductor_machine"
  },
  {
    "id": "193",
    "name": "Estensione polso manubri",
    "gruppo": "Avambracci",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_hammer_curl_man",
    "patch": {
      "romScale": 0.45
    }
  },
  {
    "id": "194",
    "name": "Estensione polso bilanciere",
    "gruppo": "Avambracci",
    "sec1": null,
    "sec2": null,
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_curl_inverso_bil",
    "patch": {
      "romScale": 0.45
    }
  },
  {
    "id": "196",
    "name": "Affondi Smith su step passo corto",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "smith",
    "focus": "Allungamento",
    "sourcePoseId": "ex_affondi_inversi_smith"
  },
  {
    "id": "198",
    "name": "Hack squat mono podalico",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": "Femorali",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_hack_squat"
  },
  {
    "id": "199",
    "name": "Reverse zottman Curl",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_curl_zottman_man"
  },
  {
    "id": "203",
    "name": "Wood chopper cavo alto",
    "gruppo": "Addominali",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_cable_woodchopper"
  },
  {
    "id": "204",
    "name": "Curl polso",
    "gruppo": "Avambracci",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_curl_concentrato_man",
    "patch": {
      "romScale": 0.45
    }
  },
  {
    "id": "205",
    "name": "Rematore manubrio petto in  appoggio su panca 30",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_rematore_manubri_panca"
  },
  {
    "id": "206",
    "name": "Face Pull con cavo alto",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "cavi",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_face_pull_cavo"
  },
  {
    "id": "208",
    "name": "Reverse fly con manubri in posizione chinata",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_alzate_posteriori_90_man"
  },
  {
    "id": "209",
    "name": "Cavo laterale per rear delt (croce)",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_alzate_posteriori_cavi"
  },
  {
    "id": "210",
    "name": "Reverse fly su panca inclinata con manubri",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_alzate_posteriori_man_panca"
  },
  {
    "id": "211",
    "name": "Rematore alto al petto con bilanciere (presa larga)",
    "gruppo": "Deltoidi post",
    "sec1": "Bicipiti",
    "sec2": "Dorso",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_rematore_bilanciere",
    "patch": {
      "gripWidthDelta": 0.08
    }
  },
  {
    "id": "212",
    "name": "Reverse fly prona su panca piana con manubri",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_alzate_posteriori_man_panca"
  },
  {
    "id": "213",
    "name": "Face pull con rotazione esterna su cavo basso",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "cavi",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_face_pull_seduto_cavo"
  },
  {
    "id": "214",
    "name": "Rear delt row su macchina a leva",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "lever",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_rematore_chest_supported"
  },
  {
    "id": "215",
    "name": "Alzata laterale a 45° con manubri in piedi",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_alzate_laterali_man"
  },
  {
    "id": "216",
    "name": "Cavo incrociato posteriore in stazione doppia",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "cavi",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_pull_apart_cavi_alti"
  },
  {
    "id": "217",
    "name": "Smith machine wide grip high row",
    "gruppo": "Deltoidi post",
    "sec1": "Bicipiti",
    "sec2": "Dorso",
    "equipment": "Macchinari",
    "machineType": "smith",
    "focus": "Neutro",
    "sourcePoseId": "ex_rematore_smith",
    "patch": {
      "gripWidthDelta": 0.08
    }
  },
  {
    "id": "218",
    "name": "Reverse fly su macchina a cavo unilaterale",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_alzate_posteriori_cavi"
  },
  {
    "id": "219",
    "name": "Rematore orizzontale con bilanciere a presa larga (torso a 45°)",
    "gruppo": "Deltoidi post",
    "sec1": "Dorso",
    "sec2": "Bicipiti",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_rematore_bilanciere",
    "patch": {
      "gripWidthDelta": 0.08
    }
  },
  {
    "id": "220",
    "name": "Lying cable rear delt fly su panca declinata",
    "gruppo": "Deltoidi post",
    "sec1": null,
    "sec2": null,
    "equipment": "cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_pull_apart_cavi_alti"
  },
  {
    "id": "221",
    "name": "Lat Pulldown con presa larga prona",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_lat_machine_larga"
  },
  {
    "id": "222",
    "name": "Lat Pulldown con impugnatura neutra a V",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_lat_machine_presa_stretta_v"
  },
  {
    "id": "224",
    "name": "Rematore bilanciere presa larga",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "bilancieri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_rematore_bilanciere",
    "patch": {
      "gripWidthDelta": 0.08
    }
  },
  {
    "id": "225",
    "name": "Rematore manubrio unilaterale con appoggio",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_rematore_manubrio_singolo"
  },
  {
    "id": "226",
    "name": "Seated Cable Row con braccio a V",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_pulley_basso_bilaterale"
  },
  {
    "id": "227",
    "name": "Chest Supported Row su macchina a leva",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "macchine",
    "machineType": "lever",
    "focus": "Accorciamento",
    "sourcePoseId": "ex_rematore_chest_supported"
  },
  {
    "id": "228",
    "name": "Straight-Arm Pulldown con cavo alto",
    "gruppo": "Dorso",
    "sec1": null,
    "sec2": null,
    "equipment": "cavi",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_pullover_cavo_corda"
  },
  {
    "id": "229",
    "name": "T-Bar Row con appoggio pettorale",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "bilancieri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_tbar_row_presa_larga"
  },
  {
    "id": "230",
    "name": "Meadows Row",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "bilancieri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_meadows_row_bil"
  },
  {
    "id": "231",
    "name": "Lat Pulldown a braccio singolo con cavo",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_lat_machine_unilaterale"
  },
  {
    "id": "232",
    "name": "Rematore a Y su panca inclinata con manubri",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_alzate_y_inclinata_man"
  },
  {
    "id": "233",
    "name": "Pullover con manubrio su panca",
    "gruppo": "Dorso",
    "sec1": null,
    "sec2": null,
    "equipment": "manubri",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_pullover_manubrio_panca"
  },
  {
    "id": "234",
    "name": "High Row su macchina a cavo",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_rematore_cavo_alto_ginocchia"
  },
  {
    "id": "235",
    "name": "Smith Machine Bent-Over Row",
    "gruppo": "Dorso",
    "sec1": "Bicipiti",
    "sec2": "Deltoidi post",
    "equipment": "Macchinari",
    "machineType": "smith",
    "focus": "Neutro",
    "sourcePoseId": "ex_rematore_smith"
  },
  {
    "id": "236",
    "name": "Zottman Curl",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_curl_zottman_man"
  },
  {
    "id": "237",
    "name": "Glute Kickback",
    "gruppo": "Glutei",
    "sec1": null,
    "sec2": null,
    "equipment": "Cavi",
    "machineType": null,
    "focus": "Accorciamento",
    "sourcePoseId": "ex_glute_kickback_cavo"
  },
  {
    "id": "238",
    "name": "panca piana bilanciere fermo al petto",
    "gruppo": "Petto",
    "sec1": "Deltoidi ant+lat",
    "sec2": "Tricipiti",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_panca_piana_bil",
    "patch": {
      "tempo": {
        "bottomPauseSec": 1.2
      }
    }
  },
  {
    "id": "239",
    "name": "panca piana bilanciere discesa lenta",
    "gruppo": "Petto",
    "sec1": "Deltoidi ant+lat",
    "sec2": "Tricipiti",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_panca_piana_bil",
    "patch": {
      "tempo": {
        "eccentricSec": 4
      }
    }
  },
  {
    "id": "240",
    "name": "Curl hammer manubri",
    "gruppo": "Bicipiti",
    "sec1": null,
    "sec2": null,
    "equipment": "Manubri",
    "machineType": null,
    "focus": "Neutro",
    "sourcePoseId": "ex_hammer_curl_man"
  },
  {
    "id": "241",
    "name": "Polpacci leg Press 90",
    "gruppo": "Polpacci",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_leg_press_calf_raise"
  },
  {
    "id": "242",
    "name": "Cyclist squat Smith machine",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "smith",
    "focus": "Allungamento",
    "sourcePoseId": "ex_squat_smith"
  },
  {
    "id": "244",
    "name": "Polpacci leg Press 90 unilaterale",
    "gruppo": "Polpacci",
    "sec1": null,
    "sec2": null,
    "equipment": "Macchinari",
    "machineType": "weight_stack",
    "focus": "Allungamento",
    "sourcePoseId": "ex_leg_press_calf_raise"
  },
  {
    "id": "247",
    "name": "Squat con pausa 3 secondi in buca",
    "gruppo": "Quadricipiti",
    "sec1": "Glutei",
    "sec2": "Femorali",
    "equipment": "Bilanciere",
    "machineType": null,
    "focus": "Allungamento",
    "sourcePoseId": "ex_back_squat_bil",
    "patch": {
      "tempo": {
        "bottomPauseSec": 3
      }
    }
  }
];

function mapGymEngineMuscle(raw: string | null, archetypeFallback?: MuscleGroup): MuscleGroup | null {
  if (!raw) return null;
  switch (raw) {
    case 'Petto':
      return 'Petto';
    case 'Dorso':
      return archetypeFallback === 'Centro Schiena & Trapezio'
        ? 'Centro Schiena & Trapezio'
        : 'Dorsali';
    case 'Deltoidi ant+lat':
      return archetypeFallback === 'Deltoidi Laterali'
        ? 'Deltoidi Laterali'
        : 'Deltoidi Anteriori';
    case 'Deltoidi post':
      return 'Deltoidi Posteriori';
    case 'Bicipiti':
    case 'Avambracci':
      return 'Bicipiti';
    case 'Tricipiti':
      return 'Tricipiti';
    case 'Quadricipiti':
    case 'Adduttori':
    case 'Cardio':
      return 'Quadricipiti';
    case 'Glutei':
    case 'Abduttori':
      return 'Glutei';
    case 'Femorali':
      return 'Femorali';
    case 'Polpacci':
      return 'Polpacci';
    case 'Addominali':
    case 'Lombari':
      return 'Addome & Core';
    default:
      return archetypeFallback ?? 'Addome & Core';
  }
}

function mapGymEngineEquipment(
  rawEquipment: string | null,
  machineType: string | null,
  archetypeFallback: EquipmentType
): EquipmentType {
  if (machineType === 'smith') return 'Multipower (Smith)';
  if (!rawEquipment) return 'Corpo Libero';
  const norm = rawEquipment.trim().toLowerCase();
  if (norm.startsWith('bilancier')) return 'Bilanciere';
  if (norm.startsWith('manubr')) return 'Manubri';
  if (norm.startsWith('cav')) return 'Cavi';
  if (norm.startsWith('macchin')) return 'Macchina Isotonica';
  if (norm.startsWith('corpo')) return 'Corpo Libero';
  return archetypeFallback;
}

function mapGymEngineResistanceProfile(focus: string): ResistanceProfile {
  const norm = focus.trim().toLowerCase();
  if (norm === 'allungamento') return 'allungamento';
  if (norm === 'accorciamento') return 'accorciamento';
  return 'intermedio';
}

export function buildGymEngineCatalog(archetypes: Exercise[]): Exercise[] {
  const byId = new Map<string, Exercise>(archetypes.map((ex) => [ex.id, ex]));
  const fallbackArch = archetypes[0];

  return GYM_ENGINE_EXERCISE_SPECS.map((spec) => {
    const arch = byId.get(spec.sourcePoseId) ?? fallbackArch;
    const primaryMuscle =
      mapGymEngineMuscle(spec.gruppo, arch.primaryMuscle) ?? arch.primaryMuscle;

    const secSet = new Set<MuscleGroup>();
    const s1 = mapGymEngineMuscle(spec.sec1);
    const s2 = mapGymEngineMuscle(spec.sec2);
    if (s1 && s1 !== primaryMuscle) secSet.add(s1);
    if (s2 && s2 !== primaryMuscle) secSet.add(s2);

    const equipment = mapGymEngineEquipment(spec.equipment, spec.machineType, arch.equipment);
    const resistanceProfile = mapGymEngineResistanceProfile(spec.focus);

    return {
      ...arch,
      id: spec.id,
      name: spec.name,
      sourcePoseId: spec.sourcePoseId,
      primaryMuscle,
      secondaryMuscles: Array.from(secSet),
      equipment,
      resistanceProfile,
      embedAvailable: spec.embedAvailable ?? true,
      ...(spec.patch ? { defaultOverridePatch: spec.patch } : {}),
    };
  });
}
