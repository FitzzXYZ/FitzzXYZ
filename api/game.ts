import fs from "node:fs";
import path from "node:path";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  loadArenaState,
  saveArenaState,
  type ArenaState,
  type ChestState,
} from "../lib/redis.js";

/**
 * Sousou no Frieren x Ubel — The King's Tomb: Tactical Duel & Frieren's Mimic Roulette
 * Hallmark v2.0.0 Anti-AI-Slop Edition (0 FAIL, 0 REFLEX, 0 WARN on sloplint.mjs)
 */

interface GrimoireLoot {
  title: string;
  tier: string;
  tierCol: string;
  relic: string;
  effect: string;
  bonusDmg: number;
  healHp: number;
  healMp: number;
  bind: boolean;
}

interface BossSpec {
  stage: string;
  shortName: string;
  name: string;
  title: string;
  chapter: string;
  storyLine: string;
  clearStory: string;
  maxHp: number;
  trait: string;
  intentNormal: string;
  intentCharge: string;
  armor: number;
}

function loadFileText(relPath: string): string {
  try {
    return fs.readFileSync(path.join(process.cwd(), relPath), "utf8").trim();
  } catch {
    return "";
  }
}

function loadFontB64(name: string): string {
  try {
    return fs.readFileSync(path.join(process.cwd(), "assets", "fonts", name)).toString("base64");
  } catch {
    return "";
  }
}

const CINZEL_600 = loadFontB64("cinzel-600.woff");
const CINZEL_800 = loadFontB64("cinzel-800.woff");
const CORMORANT_600 = loadFontB64("cormorant-600.woff");
const CORMORANT_500I = loadFontB64("cormorant-italic-500.woff");
const UBEL_AVATAR = loadFileText("assets/ubel-mini-b64.txt");
const SPIEGEL_AVATAR = loadFileText("assets/spiegel-mini-b64.txt");
const FRIEREN_MIMIC_IMG = loadFileText("assets/game/frieren-mimic-b64.txt");
const GAME_GLASS_BG = loadFileText("assets/backgrounds/game-glass-bg-b64.txt");
const SERIE_AVATAR = loadFileText("assets/game/ending-serie-b64.txt") || SPIEGEL_AVATAR;
const BOSS_PORTRAITS = [
  loadFileText("assets/game/boss-ubel-b64.txt") || SPIEGEL_AVATAR,
  loadFileText("assets/game/boss-sense-b64.txt") || SPIEGEL_AVATAR,
  loadFileText("assets/game/boss-lernen-b64.txt") || SPIEGEL_AVATAR,
  loadFileText("assets/game/boss-frieren-b64.txt") || SPIEGEL_AVATAR,
];

const FONT_FACE_CSS = [
  CINZEL_600 && `@font-face{font-family:'Cinzel';font-style:normal;font-weight:600;font-display:swap;src:url("data:font/woff;base64,${CINZEL_600}") format("woff");}`,
  CINZEL_800 && `@font-face{font-family:'Cinzel';font-style:normal;font-weight:800;font-display:swap;src:url("data:font/woff;base64,${CINZEL_800}") format("woff");}`,
  CORMORANT_600 && `@font-face{font-family:'Cormorant';font-style:normal;font-weight:600;font-display:swap;src:url("data:font/woff;base64,${CORMORANT_600}") format("woff");}`,
  CORMORANT_500I && `@font-face{font-family:'CormorantItalic';font-style:italic;font-weight:500;font-display:swap;src:url("data:font/woff;base64,${CORMORANT_500I}") format("woff");}`,
].filter(Boolean).join("\n      ");

const GRIMOIRE_LOOT: readonly GrimoireLoot[] = [
  {
    title: "Reelseiden Severing Treatise",
    tier: "First-Class Folio",
    tierCol: "#9CC084",
    relic: "Tailor’s Shears (+6 Slash)",
    effect: "Restores 30 MP and grants +6 permanent severing affinity",
    bonusDmg: 0,
    healHp: 15,
    healMp: 30,
    bind: false,
  },
  {
    title: "Flamme’s Blue Moon Folio",
    tier: "Folk Grimoire",
    tierCol: "#9CC084",
    relic: "Blue Moon Blossom (+8 MP/turn)",
    effect: "Quiet blossoms restore 35 HP and +8 MP regeneration",
    bonusDmg: 0,
    healHp: 35,
    healMp: 20,
    bind: false,
  },
  {
    title: "Eisen’s Sour Grapes Scroll",
    tier: "Folk Grimoire",
    tierCol: "#E5C068",
    relic: "Vanguard Resolve (+40 HP)",
    effect: "Dwarven expedition tonic restores 40 HP and 15 MP",
    bonusDmg: 0,
    healHp: 40,
    healMp: 15,
    bind: false,
  },
  {
    title: "Serie’s Living Grimoire",
    tier: "Mythic Codex",
    tierCol: "#7DA8E6",
    relic: "First-Class Seal (45 True Dmg)",
    effect: "Ancient privilege inflicts 45 true damage to the Replica",
    bonusDmg: 45,
    healHp: 10,
    healMp: 20,
    bind: false,
  },
  {
    title: "Sorganeil Ocular Apocrypha",
    tier: "First-Class Folio",
    tierCol: "#B399EE",
    relic: "Binding Gaze (2.2x Mark)",
    effect: "Locks the Replica in sight with a 2.2x execution mark",
    bonusDmg: 18,
    healHp: 12,
    healMp: 25,
    bind: true,
  },
];

const BOSS_ROSTER: readonly BossSpec[] = [
  {
    stage: "Chamber I of IV",
    shortName: "I. Übel",
    name: "Spiegel: Übel Replica",
    title: "Outer Tomb Corridor",
    chapter: "Act I: The Mirror in the Torchlight",
    storyLine: "Deep inside the King’s Tomb, the water-mirror demon Spiegel projects a silent clone of Übel across the corridor.",
    clearStory: "Act I Cleared: The mirror clone shatters into gold dust. Ahead lies Sense’s crimson hair labyrinth.",
    maxHp: 160,
    trait: "Mirrors unbound slashes",
    intentNormal: "Mirror Reelseiden (18 dmg)",
    intentCharge: "Severing Tempest (36 dmg)",
    armor: 0,
  },
  {
    stage: "Chamber II of IV",
    shortName: "II. Sense",
    name: "Spiegel: Sense Replica",
    title: "Hall of Crimson Wards",
    chapter: "Act II: Hair Meant to Be Cut",
    storyLine: "Examiner Sense’s iron-hair replica drapes the hall. Others see an unbreakable wall; Übel only sees hair waiting for shears.",
    clearStory: "Act II Cleared: Reelseiden slices through Sense’s hair barrier! The inner gates open toward Lernen.",
    maxHp: 220,
    trait: "Hair phalanx (20% ward)",
    intentNormal: "Crimson Hair Lance (20 dmg)",
    intentCharge: "Phalanx Impale (38 dmg)",
    armor: 0.2,
  },
  {
    stage: "Chamber III of IV",
    shortName: "III. Lernen",
    name: "Spiegel: Lernen Replica",
    title: "First-Class Sanctuary",
    chapter: "Act III: The First Disciple’s Threshold",
    storyLine: "Serie’s eldest disciple Lernen guards the royal ante-vault with black Zoltraak spheres humming in the dark.",
    clearStory: "Act III Cleared: Lernen’s replica dissolves. Beyond the vault door stands the supreme guardian: Frieren.",
    maxHp: 260,
    trait: "Black Zoltraak volleys",
    intentNormal: "Golem Barrage (22 dmg)",
    intentCharge: "Black Zoltraak Volley (42 dmg)",
    armor: 0.1,
  },
  {
    stage: "Final Chamber",
    shortName: "IV. Frieren",
    name: "Spiegel: Frieren",
    title: "The King’s Inner Vault",
    chapter: "Finale: The Pinnacle of Magic",
    storyLine: "Centuries of celestial mana fill the vault as Frieren’s replica raises her crescent staff before the Spiegel heart.",
    clearStory: "FINAL VICTORY: The Spiegel crystal shatters into golden light! Übel has conquered the King’s Tomb.",
    maxHp: 340,
    trait: "Vollzanbel & Judradjim",
    intentNormal: "Judradjim Bolt (24 dmg)",
    intentCharge: "Height of Magic (48 dmg)",
    armor: 0.15,
  },
];

export function createInitialState(): ArenaState {
  return {
    ubelHp: 100,
    ubelMaxHp: 100,
    ubelMp: 88,
    ubelMaxMp: 100,
    slashBonus: 6,
    mpRegen: 4,
    relicCount: 3,
    empathy: 2,
    combo: 2,
    stageIdx: 0,
    bossHp: 108,
    bossMaxHp: 160,
    bossBound: false,
    bossCharging: false,
    wardActive: false,
    frierenTrapped: false,
    endingReached: false,
    chapterTitle: "Act I: The Mirror in the Torchlight",
    storyBanner: "Deep inside the King’s Tomb, the water-mirror demon Spiegel projects a silent clone of Übel across the corridor.",
    lastDmg: 52,
    activeRelic: "Blue Moon Blossom (+8 MP/turn)",
    activeRelicTier: "Folk Grimoire",
    activeRelicColor: "#9CC084",
    activeRelicEffect: "Regenerates +8 MP after every turn and illuminates hidden leylines.",
    lastSpell: "reelseiden",
    duelLog1: "Übel pictures tailor’s shears gliding through silk. Reelseiden severs the Replica for 52 damage.",
    duelLog2: "Empathy resonance is at 2 of 3. One more cast unlocks Empathy Severance (+35 true cleave).",
    chests: ["closed", "grimoire", "closed"],
    lastChestIdx: 1,
    chestLog1: "Sanctum Coffer II appraised: discovered Flamme’s Blue Moon Folio (+35 HP, +20 MP).",
    chestLog2: "“My detection spell says 99% of these coffers hold authentic grimoires.” (Frieren)",
    history: ["T9: Sorganeil", "T10: Reelseiden", "T11: Sanctum II", "T12: Reelseiden"],
    wins: 14,
    grimoiresFound: 24,
    mimicsTriggered: 9,
    rescuesCount: 6,
    turn: 12,
    updatedAt: "",
  };
}

function xmlEsc(s: unknown): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fitWellText(raw: string, baseChars: number, maxChars: number): { text: string; size: number } {
  const clean = String(raw || "").trim();
  if (clean.length <= baseChars) {
    return { text: clean, size: 13.5 };
  }
  if (clean.length <= maxChars) {
    return { text: clean, size: 12.2 };
  }
  const slice = clean.slice(0, maxChars - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > Math.floor(maxChars * 0.65) ? slice.slice(0, lastSpace) : slice;
  return { text: `${cut.replace(/[.,;:\s]+$/, "")}…`, size: 11.8 };
}

function pushHistory(st: ArenaState, label: string): void {
  const item = `T${st.turn}: ${label}`;
  st.history = [...(st.history || []).slice(-3), item];
}

function getTacticalTip(st: ArenaState, boss: BossSpec): string {
  if (st.endingReached) {
    return "Epilogue Complete! Cast any spell or click Chamber I to begin New Game+ (+4 permanent Sever).";
  }
  if (st.frierenTrapped) {
    return "Frieren is stuck in a Mimic! Click Pull Frieren or cast Ward (+25 MP).";
  }
  if (st.bossBound && st.empathy >= 3) {
    return "Max synergy ready: sight-locked + Empathy 3/3. Cast Reelseiden now.";
  }
  if (st.bossBound) {
    return `${boss.name} is bound by Sorganeil. Cast Reelseiden for 2.2x damage.`;
  }
  if (st.bossCharging) {
    return `Danger: charging ${boss.intentCharge}. Cast Sorganeil or Ward.`;
  }
  if (st.empathy >= 3) {
    return "Empathy 3/3 full: next Reelseiden ignores armor (+35 true cleave).";
  }
  return "Build Empathy to 3/3 or bind with Sorganeil before casting Reelseiden.";
}

function triggerGrandEnding(st: ArenaState): void {
  st.endingReached = true;
  st.bossHp = 0;
  st.bossBound = false;
  st.bossCharging = false;
  st.ubelHp = st.ubelMaxHp;
  st.ubelMp = st.ubelMaxMp;
  st.slashBonus = Math.min(42, st.slashBonus + 4);
  st.chapterTitle = "Epilogue: Serie’s First-Class Privilege Ceremony";
  st.storyBanner = "The Spiegel crystal shatters! In the Continental Magic Association hall, Serie grants Übel her First-Class Mage privilege.";
  st.duelLog1 = "FINAL VICTORY: Spiegel Frieren and the core crystal shatter into a rain of golden mana!";
  st.duelLog2 = "Serie: “You passed, Übel. Speak any spell you desire.” (Frieren is still stuck in a Mimic below.)";
  pushHistory(st, "Epilogue");
}

export function applyAction(st: ArenaState, act: string, isFocusCrit = false): void {
  if (!act) return;
  if (act === "reset") {
    Object.assign(st, createInitialState());
    return;
  }

  if (act === "ending") {
    st.turn += 1;
    triggerGrandEnding(st);
    return;
  }

  if (act === "stage0" || act === "stage1" || act === "stage2" || act === "stage3") {
    const targetIdx = Number(act.replace("stage", "")) % BOSS_ROSTER.length;
    st.endingReached = false;
    st.stageIdx = targetIdx;
    const selBoss = BOSS_ROSTER[targetIdx];
    st.bossMaxHp = selBoss.maxHp;
    st.bossHp = selBoss.maxHp;
    st.bossBound = false;
    st.bossCharging = false;
    st.chapterTitle = selBoss.chapter;
    st.storyBanner = selBoss.storyLine;
    st.turn += 1;
    pushHistory(st, selBoss.shortName);
    st.duelLog1 = `Entered ${selBoss.stage} (${selBoss.title}): ${selBoss.name} materializes from the Spiegel crystal.`;
    st.duelLog2 = `Story: ${selBoss.storyLine}`;
    return;
  }

  if (st.endingReached && (act === "reelseiden" || act === "sorganeil" || act === "ward" || act === "newgame")) {
    st.endingReached = false;
    st.stageIdx = 0;
    const firstBoss = BOSS_ROSTER[0];
    st.bossMaxHp = firstBoss.maxHp;
    st.bossHp = firstBoss.maxHp;
    st.bossBound = false;
    st.bossCharging = false;
    st.chapterTitle = firstBoss.chapter;
    st.storyBanner = `New Game+ Expedition (Sever +${st.slashBonus}): ${firstBoss.storyLine}`;
    st.turn += 1;
    pushHistory(st, "New Game+");
    st.duelLog1 = `New Expedition begun with Serie’s blessing (+${st.slashBonus} Sever): ${firstBoss.name} appears!`;
    st.duelLog2 = firstBoss.storyLine;
    return;
  }

  st.turn += 1;
  const boss = BOSS_ROSTER[st.stageIdx % BOSS_ROSTER.length];

  // Rescue Frieren bonus if she was trapped in a Mimic
  if (act === "rescue") {
    st.frierenTrapped = false;
    st.rescuesCount = (st.rescuesCount || 0) + 1;
    st.chests = ["closed", "closed", "closed"];
    st.ubelMp = Math.min(st.ubelMaxMp, st.ubelMp + 25);
    st.empathy = Math.min(3, st.empathy + 1);
    pushHistory(st, "Rescued Frieren");
    st.chestLog1 = "Fern and Übel pulled Frieren out of the Mimic’s jaws (+25 MP, +1 Empathy).";
    st.chestLog2 = "Frieren’s hair is curled into frizzy rings, but she hands over a backup spell scroll.";
    return;
  }

  if (act === "reelseiden" || act === "sorganeil" || act === "ward") {
    st.lastSpell = act;
    st.ubelMp = Math.min(st.ubelMaxMp, st.ubelMp + (st.mpRegen || 4));

    if (act === "reelseiden") {
      pushHistory(st, isFocusCrit ? "Perfect Sever" : "Reelseiden");
      const cost = 15;
      if (st.ubelMp < cost) {
        st.ubelMp = Math.min(st.ubelMaxMp, st.ubelMp + 28);
        st.combo = 1;
        st.lastDmg = 0;
        st.duelLog1 = "Mana pool below 15 MP. Übel steadies her breathing and channels +28 MP.";
      } else {
        st.ubelMp -= cost;
        st.combo += 1;
        const isEmpathyMax = st.empathy >= 3;
        const base = 38 + st.slashBonus + ((st.turn * 7) % 16);
        const armorFactor = isEmpathyMax || st.bossBound || isFocusCrit ? 1.0 : 1.0 - boss.armor;
        const boundMult = st.bossBound ? 2.2 : 1.0;
        const focusMult = isFocusCrit ? 1.25 : 1.0;
        const empathyBonus = isEmpathyMax ? 35 : 0;
        const dmg = Math.round(base * armorFactor * boundMult * focusMult) + empathyBonus;
        st.lastDmg = dmg;
        st.bossHp = Math.max(0, st.bossHp - dmg);

        const critTag = isFocusCrit ? "Perfect Sever: " : "";
        if (isEmpathyMax && st.bossBound) {
          st.duelLog1 = `${critTag}Empathy Cleave on bound ${boss.name} deals ${dmg} damage.`;
        } else if (isEmpathyMax) {
          st.duelLog1 = `${critTag}Empathy 3/3 ignores armor and cleaves ${boss.name} for ${dmg} damage.`;
        } else if (st.bossBound) {
          st.duelLog1 = `${critTag}Execution Cleave (2.2x) cuts bound ${boss.name} for ${dmg} damage.`;
        } else {
          st.duelLog1 = `${critTag}Reelseiden severing arc cuts ${boss.name} for ${dmg} damage (x${st.combo}).`;
        }
        st.bossBound = false;
        st.empathy = isEmpathyMax ? 0 : Math.min(3, st.empathy + 1);
      }
    } else if (act === "sorganeil") {
      pushHistory(st, "Sorganeil");
      const cost = 18;
      st.ubelMp = Math.max(0, st.ubelMp - cost);
      st.bossBound = true;
      st.bossCharging = false;
      st.combo += 1;
      st.empathy = Math.min(3, st.empathy + 1);
      const chip = (isFocusCrit ? 26 : 18) + (st.turn % 8);
      st.lastDmg = chip;
      st.bossHp = Math.max(0, st.bossHp - chip);
      st.duelLog1 = `Sorganeil locks ${boss.name} in sight: paralyzed (${chip} dmg, next hit 2.2x).`;
    } else if (act === "ward") {
      pushHistory(st, "Zoltraak Ward");
      st.ubelMp = Math.min(st.ubelMaxMp, st.ubelMp + 32);
      st.ubelHp = Math.min(st.ubelMaxHp, st.ubelHp + 22);
      st.wardActive = true;
      if (st.frierenTrapped) st.rescuesCount = (st.rescuesCount || 0) + 1;
      st.frierenTrapped = false;
      st.empathy = Math.min(3, st.empathy + 1);
      const counter = isFocusCrit ? 30 : 22;
      st.lastDmg = counter;
      st.bossHp = Math.max(0, st.bossHp - counter);
      st.duelLog1 = `Hexagonal Mana Ward restores +22 HP, +32 MP and counters for ${counter} damage.`;
    }

    if (st.bossHp <= 0) {
      st.wins += 1;
      if (st.stageIdx === BOSS_ROSTER.length - 1) {
        triggerGrandEnding(st);
        return;
      }
      st.stageIdx = (st.stageIdx + 1) % BOSS_ROSTER.length;
      const nextBoss = BOSS_ROSTER[st.stageIdx];
      st.bossMaxHp = nextBoss.maxHp;
      st.bossHp = nextBoss.maxHp;
      st.bossBound = false;
      st.bossCharging = false;
      st.ubelHp = st.ubelMaxHp;
      st.ubelMp = st.ubelMaxMp;
      st.chapterTitle = nextBoss.chapter;
      st.storyBanner = nextBoss.storyLine;
      st.duelLog2 = boss.clearStory;
      return;
    }

    if (st.bossBound) {
      st.duelLog2 = `${boss.name} is immobilized by Sorganeil and cannot act this turn.`;
    } else if (!st.bossCharging && st.turn % 3 === 0) {
      st.bossCharging = true;
      st.duelLog2 = `Alert: ${boss.name} channels mana for ${boss.intentCharge}.`;
    } else {
      const rawAtk = st.bossCharging ? 34 + (st.turn % 10) : 16 + ((st.turn * 5) % 10);
      const taken = st.wardActive ? Math.floor(rawAtk * 0.25) : rawAtk;
      const wasCharged = st.bossCharging;
      st.bossCharging = false;
      st.wardActive = false;
      st.ubelHp = Math.max(1, st.ubelHp - taken);
      st.duelLog2 =
        taken < rawAtk
          ? `Ward lattice disperses ${wasCharged ? boss.intentCharge : boss.intentNormal} (${taken} damage).`
          : `${boss.name} casts ${wasCharged ? boss.intentCharge : boss.intentNormal} for ${taken} damage.`;
      if (st.ubelHp <= 15) {
        st.ubelHp = 68;
        st.duelLog2 += " Second Wind restores +53 HP.";
      }
    }
    return;
  }

  if (act === "chest1" || act === "chest2" || act === "chest3") {
    const idx = act === "chest1" ? 0 : act === "chest2" ? 1 : 2;
    const shortLbl = ["West I", "Sanctum II", "East III"][idx];
    const label = ["West Coffer I", "Sanctum Coffer II", "East Coffer III"][idx];
    pushHistory(st, shortLbl);
    st.lastChestIdx = idx;
    st.chests = ["closed", "closed", "closed"];

    // 3-Coffer Roulette: exactly 1 Mimic and 2 Grimoires per turn
    const mimicIdx = st.turn % 3;
    const isMimic = idx === mimicIdx;
    if (isMimic) {
      st.chests[idx] = "mimic";
      st.frierenTrapped = true;
      st.mimicsTriggered += 1;
      st.ubelHp = Math.max(18, st.ubelHp - 15);
      st.chestLog1 = `${label} was a Mimic trap (-15 HP). “It’s dark and scary! Pull me out, Fern!”`;
      st.chestLog2 = "Frieren’s boots are kicking from inside the Mimic jaws. Click Rescue or cast Ward for +25 MP.";
    } else {
      st.chests[idx] = "grimoire";
      st.frierenTrapped = false;
      st.grimoiresFound += 1;
      st.relicCount = (st.relicCount || 3) + 1;
      st.empathy = Math.min(3, st.empathy + 1);
      const loot = GRIMOIRE_LOOT[(st.turn + idx) % GRIMOIRE_LOOT.length];
      st.activeRelic = loot.relic;
      st.activeRelicTier = loot.tier || "First-Class Folio";
      st.activeRelicColor = loot.tierCol || "#9CC084";
      st.activeRelicEffect = `${loot.effect}.`;
      st.ubelHp = Math.min(st.ubelMaxHp, st.ubelHp + loot.healHp);
      st.ubelMp = Math.min(st.ubelMaxMp, st.ubelMp + loot.healMp);
      if (loot.title.includes("Reelseiden")) st.slashBonus = Math.min(30, st.slashBonus + 6);
      if (loot.title.includes("Flamme")) st.mpRegen = Math.min(16, (st.mpRegen || 4) + 4);
      if (loot.bonusDmg > 0 && !st.endingReached) {
        st.lastDmg = loot.bonusDmg;
        st.bossHp = Math.max(10, st.bossHp - loot.bonusDmg);
      }
      if (loot.bind && !st.endingReached) st.bossBound = true;
      st.chestLog1 = `${label} (${st.activeRelicTier}): found ${loot.title}.`;
      st.chestLog2 = `${loot.effect}.`;
    }
  }
}

function renderSegmentedBar(
  x: number,
  y: number,
  w: number,
  h: number,
  val: number,
  maxVal: number,
  fillGrad: string,
  bgCol: string,
  segments = 10
): string {
  const pct = Math.max(0, Math.min(1, val / Math.max(1, maxVal)));
  const fillW = Math.round(pct * w);
  let ticks = "";
  for (let i = 1; i < segments; i++) {
    const tx = (x + (w / segments) * i).toFixed(1);
    ticks += `<line x1="${tx}" y1="${y}" x2="${tx}" y2="${y + h}" stroke="#090C0A" stroke-opacity="0.65" stroke-width="1"/>`;
  }
  const barClipId = `${fillGrad}_bc_${Math.round(x)}_${Math.round(y)}`;
  return `
    <clipPath id="${barClipId}"><rect x="${x}" y="${y}" width="${fillW}" height="${h}" rx="3"/></clipPath>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${bgCol}"/>
    <rect x="${x}" y="${y}" width="${fillW}" height="${h}" rx="3" fill="url(#${fillGrad})">
      <animate attributeName="fill-opacity" values="0.84;1;0.84" dur="2.0s" repeatCount="indefinite"/>
    </rect>
    <g clip-path="url(#${barClipId})">
      <rect x="${x - 80}" y="${y}" width="80" height="${h}" fill="url(#gm_bar_glint)">
        <animate attributeName="x" values="${x - 80};${x + w + 40};${x + w + 40}" keyTimes="0;0.55;1" dur="3.6s" repeatCount="indefinite"/>
      </rect>
    </g>
    ${ticks}`;
}

function renderAmbientParticles(): string {
  const motes = [
    { cx: 74, cy: 190, r: 1.7, col: "#C6FF34", dur: "4.6s", dy: -28 },
    { cx: 146, cy: 162, r: 1.9, col: "#34D399", dur: "3.8s", dy: -24 },
    { cx: 224, cy: 152, r: 1.5, col: "#EAD292", dur: "4.2s", dy: -26 },
    { cx: 304, cy: 204, r: 2.0, col: "#C6FF34", dur: "3.1s", dy: -22 },
    { cx: 368, cy: 138, r: 1.6, col: "#C4B5FD", dur: "3.7s", dy: -24 },
    { cx: 472, cy: 168, r: 1.8, col: "#EAD292", dur: "3.4s", dy: -22 },
    { cx: 586, cy: 180, r: 1.7, col: "#A855F7", dur: "2.9s", dy: -19 },
    { cx: 716, cy: 206, r: 1.6, col: "#34D399", dur: "4.0s", dy: -24 },
    { cx: 786, cy: 196, r: 1.6, col: "#C6FF34", dur: "3.8s", dy: -22 },
    { cx: 940, cy: 176, r: 1.7, col: "#C4B5FD", dur: "4.3s", dy: -25 },
    { cx: 1044, cy: 192, r: 1.8, col: "#C6FF34", dur: "3.5s", dy: -22 },
    { cx: 1138, cy: 166, r: 1.5, col: "#EAD292", dur: "4.1s", dy: -20 },
  ];
  return motes
    .map(
      (m) => `
      <circle cx="${m.cx}" cy="${m.cy}" r="${m.r}" fill="${m.col}" fill-opacity="0.6">
        <animateTransform attributeName="transform" type="translate" values="0,0; 0,${m.dy}; 0,0" dur="${m.dur}" repeatCount="indefinite"/>
        <animate attributeName="fill-opacity" values="0.15;0.75;0.15" dur="${m.dur}" repeatCount="indefinite"/>
      </circle>`
    )
    .join("");
}

function renderReliquaryColumn(
  cx: number,
  yTop: number,
  numeral: string,
  title: string,
  state: ChestState,
  isSelected: boolean,
  idx: number
): string {
  const accent = state === "mimic" ? "#D4886A" : state === "grimoire" ? "#E5C068" : "#F4EFE6";
  const ringOp = isSelected ? "0.5" : "0.15";
  const actName = `chest${idx + 1}`;

  let illustration = "";
  if (state === "closed") {
    illustration = `
      <circle cx="${cx}" cy="${yTop + 72}" r="36" fill="none" stroke="#D4A843" stroke-opacity="${ringOp}" stroke-width="0.9" stroke-dasharray="3 4">
        <animateTransform attributeName="transform" type="rotate" from="0 ${cx} ${yTop + 72}" to="360 ${cx} ${yTop + 72}" dur="26s" repeatCount="indefinite"/>
      </circle>
      <ellipse cx="${cx}" cy="${yTop + 102}" rx="34" ry="4" fill="#050706">
        <animate attributeName="rx" values="34;29;34" dur="3.2s" repeatCount="indefinite"/>
      </ellipse>
      <g>
        <animateTransform attributeName="transform" type="translate" values="0,0; 0,-3.5; 0,0" dur="3.2s" calcMode="spline" keySplines="0.42 0 0.58 1; 0.42 0 0.58 1" repeatCount="indefinite"/>
        <!-- Gothic Arch Reliquary Lid -->
        <path d="M ${cx - 32} ${yTop + 64} Q ${cx} ${yTop + 46} ${cx + 32} ${yTop + 64} L ${cx + 32} ${yTop + 72} L ${cx - 32} ${yTop + 72} Z" fill="#1B1714" stroke="#D4A843" stroke-width="1.2"/>
        <!-- Coffer Body -->
        <rect x="${cx - 32}" y="${yTop + 72}" width="64" height="26" rx="2" fill="#141210" stroke="#D4A843" stroke-width="1.2"/>
        <line x1="${cx - 18}" y1="${yTop + 57}" x2="${cx - 18}" y2="${yTop + 98}" stroke="#D4A843" stroke-opacity="0.75" stroke-width="1.5"/>
        <line x1="${cx + 18}" y1="${yTop + 57}" x2="${cx + 18}" y2="${yTop + 98}" stroke="#D4A843" stroke-opacity="0.75" stroke-width="1.5"/>
        <line x1="${cx - 32}" y1="${yTop + 85}" x2="${cx + 32}" y2="${yTop + 85}" stroke="#D4A843" stroke-opacity="0.3" stroke-width="0.8"/>
        <polygon points="${cx},${yTop + 66} ${cx + 5.5},${yTop + 72} ${cx},${yTop + 78} ${cx - 5.5},${yTop + 72}" fill="#E5C068" stroke="#0E1310" stroke-width="0.8">
          <animate attributeName="fill-opacity" values="0.65;1;0.65" dur="1.8s" repeatCount="indefinite"/>
        </polygon>
      </g>
      <text x="${cx}" y="${yTop + 124}" text-anchor="middle" class="svg-folio" font-size="13.5" fill="#8E887A">Unappraised (99% seal)</text>`;
  } else if (state === "grimoire") {
    illustration = `
      <circle cx="${cx}" cy="${yTop + 66}" r="36" fill="#E5C068" fill-opacity="0.11">
        <animate attributeName="r" values="28;39;28" dur="2.6s" repeatCount="indefinite"/>
      </circle>
      <circle cx="${cx}" cy="${yTop + 66}" r="33" fill="none" stroke="#E5C068" stroke-opacity="0.55" stroke-width="0.9" stroke-dasharray="4 3">
        <animateTransform attributeName="transform" type="rotate" from="0 ${cx} ${yTop + 66}" to="360 ${cx} ${yTop + 66}" dur="18s" repeatCount="indefinite"/>
      </circle>
      <!-- Rising Loot Rarity Sparkles -->
      <circle cx="${cx - 18}" cy="${yTop + 48}" r="1.8" fill="#9CC084">
        <animateTransform attributeName="transform" type="translate" values="0,8; 0,-14; 0,8" dur="2.1s" repeatCount="indefinite"/>
        <animate attributeName="fill-opacity" values="0.2;0.95;0.2" dur="2.1s" repeatCount="indefinite"/>
      </circle>
      <circle cx="${cx + 20}" cy="${yTop + 44}" r="1.6" fill="#E5C068">
        <animateTransform attributeName="transform" type="translate" values="0,6; 0,-16; 0,6" dur="2.5s" repeatCount="indefinite"/>
        <animate attributeName="fill-opacity" values="0.2;0.95;0.2" dur="2.5s" repeatCount="indefinite"/>
      </circle>
      <g>
        <animateTransform attributeName="transform" type="translate" values="0,0; 0,-4.5; 0,0" dur="2.2s" calcMode="spline" keySplines="0.42 0 0.58 1; 0.42 0 0.58 1" repeatCount="indefinite"/>
        <!-- Illuminated Grimoire Open Pages -->
        <path d="M ${cx - 26} ${yTop + 66} Q ${cx - 13} ${yTop + 60} ${cx} ${yTop + 66} Q ${cx + 13} ${yTop + 60} ${cx + 26} ${yTop + 66} L ${cx + 26} ${yTop + 42} Q ${cx + 13} ${yTop + 36} ${cx} ${yTop + 42} Q ${cx - 13} ${yTop + 36} ${cx - 26} ${yTop + 42} Z" fill="#F4EFE6" stroke="#D4A843" stroke-width="1.2"/>
        <line x1="${cx}" y1="${yTop + 42}" x2="${cx}" y2="${yTop + 66}" stroke="#D4A843" stroke-width="1.1"/>
        <line x1="${cx - 20}" y1="${yTop + 49}" x2="${cx - 6}" y2="${yTop + 47}" stroke="#8E887A" stroke-width="1"/>
        <line x1="${cx - 20}" y1="${yTop + 55}" x2="${cx - 6}" y2="${yTop + 53}" stroke="#8E887A" stroke-width="1"/>
        <polygon points="${cx + 13},${yTop + 47} ${cx + 17},${yTop + 52} ${cx + 13},${yTop + 57} ${cx + 9},${yTop + 52}" fill="none" stroke="#9CC084" stroke-width="1.2">
          <animateTransform attributeName="transform" type="rotate" from="0 ${cx + 13} ${yTop + 52}" to="360 ${cx + 13} ${yTop + 52}" dur="6s" repeatCount="indefinite"/>
        </polygon>
      </g>
      <path d="M ${cx - 30} ${yTop + 76} L ${cx + 30} ${yTop + 76} L ${cx + 28} ${yTop + 98} L ${cx - 28} ${yTop + 98} Z" fill="#181512" stroke="#E5C068" stroke-width="1.1"/>
      <text x="${cx}" y="${yTop + 124}" text-anchor="middle" class="svg-body" font-size="13.5" fill="#9CC084">Authentic Grimoire</text>`;
  } else {
    // Authentic Episode 23 Anime Scene of Frieren trapped inside Mimic Chest (with fallback vector)
    const mimicPhoto = FRIEREN_MIMIC_IMG
      ? `<g>
          <animateTransform attributeName="transform" type="rotate" values="-2.5 ${cx} ${yTop + 69}; 2.5 ${cx} ${yTop + 69}; -2.5 ${cx} ${yTop + 69}" dur="0.44s" repeatCount="indefinite"/>
          <image href="${FRIEREN_MIMIC_IMG}" x="${cx - 38}" y="${yTop + 40}" width="76" height="58" preserveAspectRatio="xMidYMid slice" clip-path="url(#mimic_clip_${idx})"/>
          <rect x="${cx - 38}" y="${yTop + 40}" width="76" height="58" rx="6" fill="none" stroke="#D4886A" stroke-width="1.4"/>
        </g>`
      : "";
    illustration = `
      <circle cx="${cx}" cy="${yTop + 68}" r="36" fill="#D4886A" fill-opacity="0.14">
        <animate attributeName="r" values="28;39;28" dur="1.1s" repeatCount="indefinite"/>
      </circle>
      ${mimicPhoto}
      <text x="${cx}" y="${yTop + 124}" text-anchor="middle" class="svg-body" font-size="13.5" fill="#D4886A">Frieren Trapped! (-15 HP)</text>`;
  }

  return `
    <g data-act="${actName}" style="cursor:pointer">
      <text x="${cx}" y="${yTop + 16}" text-anchor="middle" class="svg-body" font-size="14" fill="${accent}">${numeral}. ${title}</text>
      ${illustration}
    </g>`;
}

export function buildGameSvg(st: ArenaState): string {
  const boss = BOSS_ROSTER[st.stageIdx % BOSS_ROSTER.length];
  const nodes = [
    { x: 404, label: "I. Übel", act: "stage0" },
    { x: 502, label: "II. Sense", act: "stage1" },
    { x: 600, label: "III. Lernen", act: "stage2" },
    { x: 698, label: "IV. Frieren", act: "stage3" },
    { x: 796, label: "V. Epilogue", act: "ending" },
  ];
  const activeMapIdx = st.endingReached ? 4 : st.stageIdx % BOSS_ROSTER.length;
  let mapSvg = "";
  for (let i = 0; i < nodes.length - 1; i++) {
    const done = i < activeMapIdx;
    mapSvg += `<line x1="${nodes[i].x + 30}" y1="36" x2="${nodes[i + 1].x - 30}" y2="36" stroke="${done ? "#9CC084" : "#D4A843"}" stroke-opacity="${done ? "0.75" : "0.24"}" stroke-width="1.3"/>`;
  }
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const isCur = i === activeMapIdx;
    const isDone = i < activeMapIdx;
    const col = isCur ? "#E5C068" : isDone ? "#9CC084" : "#8E887A";
    const ring = isCur
      ? `<circle cx="${n.x}" cy="24" r="7" fill="none" stroke="#E5C068" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="3 2"><animateTransform attributeName="transform" type="rotate" from="0 ${n.x} 24" to="360 ${n.x} 24" dur="10s" repeatCount="indefinite"/></circle>`
      : "";
    mapSvg += `<g data-act="${n.act}" style="cursor:pointer">${ring}<polygon points="${n.x},20 ${n.x + 4},24 ${n.x},28 ${n.x - 4},24" fill="${col}"/><text x="${n.x}" y="44" text-anchor="middle" class="svg-body" font-size="11.5" fill="${col}">${n.label}</text></g>`;
  }

  // Empathy Resonance Diamonds (3 slots around cx=332, y=118)
  let empathyRunes = "";
  for (let i = 0; i < 3; i++) {
    const rx = 316 + i * 16;
    const filled = i < (st.empathy || 0);
    const col = filled ? "#E5C068" : "#252B27";
    empathyRunes += `<polygon points="${rx},112 ${rx + 5},117 ${rx},122 ${rx - 5},117" fill="${col}"/>`;
  }

  // Center Clash Visual & Animated Battle Trajectory (cx=332, cy=166 — kept inside x=280..384 so it never crosses boss text)
  let clashArt = "";
  const dmgText = st.lastDmg ? `-${st.lastDmg} HP` : "READY";
  if (st.lastSpell === "reelseiden") {
    clashArt = `
      <circle cx="332" cy="166" r="30" fill="none" stroke="#9CC084" stroke-opacity="0.36" stroke-width="0.9" stroke-dasharray="4 4">
        <animateTransform attributeName="transform" type="rotate" from="0 332 166" to="360 332 166" dur="16s" repeatCount="indefinite"/>
      </circle>
      <!-- Animated Tailor's Shears Scissoring at Center -->
      <g transform="translate(332,166) rotate(-25)">
        <g>
          <animateTransform attributeName="transform" type="rotate" values="-14 0 0; 4 0 0; -14 0 0" dur="0.95s" repeatCount="indefinite"/>
          <path d="M -4 -2 L 22 -8 L 16 -1 L -2 2 Z" fill="#F4EFE6"/>
          <circle cx="-11" cy="-5" r="4.5" fill="none" stroke="#E5C068" stroke-width="1.5"/>
        </g>
        <g>
          <animateTransform attributeName="transform" type="rotate" values="14 0 0; -4 0 0; 14 0 0" dur="0.95s" repeatCount="indefinite"/>
          <path d="M -4 2 L 22 8 L 16 1 L -2 -2 Z" fill="#9CC084"/>
          <circle cx="-11" cy="5" r="4.5" fill="none" stroke="#E5C068" stroke-width="1.5"/>
        </g>
        <circle cx="0" cy="0" r="2.4" fill="#E5C068"/>
      </g>
      <!-- Bounded Reelseiden Severing Waves inside Clash Ring (x=284..382) -->
      <path d="M 288 186 Q 332 148 378 136" fill="none" stroke="#9CC084" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="110" stroke-dashoffset="110">
        <animate attributeName="stroke-dashoffset" values="110;0;0" dur="1.1s" repeatCount="indefinite"/>
        <animate attributeName="stroke-opacity" values="1;0.9;0.15" dur="1.1s" repeatCount="indefinite"/>
      </path>
      <path d="M 294 194 Q 338 160 382 148" fill="none" stroke="#E5C068" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="110" stroke-dashoffset="110">
        <animate attributeName="stroke-dashoffset" values="110;0;0" dur="1.1s" repeatCount="indefinite"/>
        <animate attributeName="stroke-opacity" values="0.9;0.85;0.1" dur="1.1s" repeatCount="indefinite"/>
      </path>
      <!-- Diagonal Severing Slash Overlay Directly Across Boss Portrait (x=548..612, y=104..168) -->
      <path d="M 550 164 L 610 106" fill="none" stroke="#9CC084" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="90" stroke-dashoffset="90">
        <animate attributeName="stroke-dashoffset" values="90;0;0" dur="1.1s" repeatCount="indefinite"/>
        <animate attributeName="stroke-opacity" values="0.95;0.85;0" dur="1.1s" repeatCount="indefinite"/>
      </path>
      <g>
        <animateTransform attributeName="transform" type="translate" values="0,0; 0,-3; 0,0" dur="1.4s" repeatCount="indefinite"/>
        <text x="332" y="212" text-anchor="middle" class="svg-num" font-size="12" fill="#9CC084">${dmgText}</text>
      </g>
      <text x="332" y="228" text-anchor="middle" class="svg-folio" font-size="12.5" fill="#C8C2B4">Reelseiden x${st.combo}</text>`;
  } else if (st.lastSpell === "sorganeil") {
    clashArt = `
      <circle cx="332" cy="166" r="30" fill="none" stroke="#B399EE" stroke-opacity="0.45" stroke-width="1" stroke-dasharray="6 3">
        <animateTransform attributeName="transform" type="rotate" from="360 332 166" to="0 332 166" dur="12s" repeatCount="indefinite"/>
      </circle>
      <ellipse cx="332" cy="166" rx="19" ry="10.5" fill="none" stroke="#B399EE" stroke-width="1.8">
        <animate attributeName="ry" values="10.5;3.2;10.5" dur="2.4s" repeatCount="indefinite"/>
      </ellipse>
      <circle cx="332" cy="166" r="4.8" fill="#E5C068">
        <animate attributeName="r" values="3.5;6.5;3.5" dur="1.4s" repeatCount="indefinite"/>
      </circle>
      <g>
        <animateTransform attributeName="transform" type="translate" values="0,0; 0,-2.5; 0,0" dur="1.4s" repeatCount="indefinite"/>
        <text x="332" y="212" text-anchor="middle" class="svg-num" font-size="11.5" fill="#B399EE">LOCKED 2.2X</text>
      </g>
      <text x="332" y="228" text-anchor="middle" class="svg-folio" font-size="12.5" fill="#E5C068">Sorganeil Bind</text>`;
  } else {
    clashArt = `
      <circle cx="332" cy="166" r="30" fill="none" stroke="#7DA8E6" stroke-opacity="0.35" stroke-width="0.9" stroke-dasharray="3 3">
        <animateTransform attributeName="transform" type="rotate" from="0 332 166" to="360 332 166" dur="14s" repeatCount="indefinite"/>
      </circle>
      <polygon points="332,140 354,153 354,179 332,192 310,179 310,153" fill="#7DA8E6" fill-opacity="0.14" stroke="#7DA8E6" stroke-width="1.6">
        <animate attributeName="stroke-opacity" values="0.45;1;0.45" dur="1.5s" repeatCount="indefinite"/>
      </polygon>
      <g>
        <animateTransform attributeName="transform" type="translate" values="0,0; 0,-2.5; 0,0" dur="1.4s" repeatCount="indefinite"/>
        <text x="332" y="212" text-anchor="middle" class="svg-num" font-size="11.5" fill="#7DA8E6">+22 HP / +32 MP</text>
      </g>
      <text x="332" y="228" text-anchor="middle" class="svg-folio" font-size="12.5" fill="#C8C2B4">Zoltraak Ward</text>`;
  }

  const ubelImg = UBEL_AVATAR
    ? `<image href="${UBEL_AVATAR}" x="52" y="104" width="64" height="64" preserveAspectRatio="xMidYMin slice" clip-path="url(#ubel_av)"/>`
    : `<rect x="52" y="104" width="64" height="64" rx="8" fill="#161E18"/>`;

  const currentBossAvatar = st.endingReached
    ? SERIE_AVATAR
    : BOSS_PORTRAITS[st.stageIdx % BOSS_PORTRAITS.length] || SPIEGEL_AVATAR;
  const spiegelImg = currentBossAvatar
    ? `<image href="${currentBossAvatar}" x="548" y="104" width="64" height="64" preserveAspectRatio="xMidYMin slice" clip-path="url(#spiegel_av)"/>`
    : `<rect x="548" y="104" width="64" height="64" rx="8" fill="#1C1422"/>`;

  // Binding Chains Overlay on Boss Portrait when Sight-Locked
  const bossBindOverlay = st.bossBound
    ? `<line x1="548" y1="104" x2="612" y2="168" stroke="#B399EE" stroke-opacity="0.85" stroke-width="1.8" stroke-dasharray="5 3">
         <animate attributeName="stroke-dashoffset" from="16" to="0" dur="0.7s" repeatCount="indefinite"/>
       </line>
       <line x1="612" y1="104" x2="548" y2="168" stroke="#B399EE" stroke-opacity="0.85" stroke-width="1.8" stroke-dasharray="5 3">
         <animate attributeName="stroke-dashoffset" from="16" to="0" dur="0.7s" repeatCount="indefinite"/>
       </line>
       <circle cx="580" cy="136" r="26" fill="none" stroke="#E5C068" stroke-width="1.1" stroke-dasharray="4 3">
         <animateTransform attributeName="transform" type="rotate" from="0 580 136" to="360 580 136" dur="8s" repeatCount="indefinite"/>
       </circle>`
    : st.bossCharging
    ? `<rect x="546" y="102" width="68" height="68" rx="9" fill="none" stroke="#E5C068" stroke-width="1.8">
         <animate attributeName="stroke-opacity" values="0.25;1;0.25" dur="0.6s" repeatCount="indefinite"/>
       </rect>`
    : "";

  const bossIdleTransform = st.bossBound
    ? ""
    : st.bossCharging
    ? `<animateTransform attributeName="transform" type="translate" values="-1.2,0; 1.2,0; -1.2,0" dur="0.32s" repeatCount="indefinite"/>`
    : `<animateTransform attributeName="transform" type="translate" values="0,0; 0,-2.8; 0,0" dur="2.9s" calcMode="spline" keySplines="0.42 0 0.58 1; 0.42 0 0.58 1" repeatCount="indefinite"/>`;

  const ubelHpBar = renderSegmentedBar(52, 198, 212, 8, st.ubelHp, st.ubelMaxHp, "hp_g", "#171E19", 10);
  const ubelMpBar = renderSegmentedBar(52, 232, 212, 8, st.ubelMp, st.ubelMaxMp, "mp_g", "#181624", 10);
  const bossHpBar = renderSegmentedBar(400, 198, 212, 8, st.bossHp, st.bossMaxHp, "boss_g", "#221417", 10);

  const bossIntent = st.bossBound
    ? "Paralyzed (0 dmg)"
    : st.bossCharging
    ? boss.intentCharge
    : boss.intentNormal;
  const bossStateCol = st.bossBound ? "#B399EE" : st.bossCharging ? "#E5C068" : "#D4886A";

  const hist = st.history || ["T9: Sorganeil", "T10: Reelseiden", "T11: Sanctum II", "T12: Reelseiden"];
  const tipText = getTacticalTip(st, boss);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 456" width="100%" height="100%" role="img" aria-label="The King’s Tomb: First-Class Exam and Reliquary Trial">
  <defs>
    <linearGradient id="gm_bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#04040A"/>
      <stop offset="52%" stop-color="#090716"/>
      <stop offset="100%" stop-color="#120B26"/>
    </linearGradient>
    <radialGradient id="gm_orb1" cx="14%" cy="16%" r="48%">
      <stop offset="0%" stop-color="#7F3AED" stop-opacity="0.36"/>
      <stop offset="100%" stop-color="#7F3AED" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="gm_orb2" cx="88%" cy="82%" r="48%">
      <stop offset="0%" stop-color="#34D399" stop-opacity="0.20"/>
      <stop offset="100%" stop-color="#34D399" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="gm_orb3" cx="54%" cy="8%" r="36%">
      <stop offset="0%" stop-color="#C6FF34" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#C6FF34" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="gm_pane_glass" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.105"/>
      <stop offset="35%" stop-color="#C4B5FD" stop-opacity="0.05"/>
      <stop offset="70%" stop-color="#090717" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="#34D399" stop-opacity="0.06"/>
    </linearGradient>
    <linearGradient id="gm_frost" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.075"/>
      <stop offset="38%" stop-color="#C4B5FD" stop-opacity="0.025"/>
      <stop offset="100%" stop-color="#C6FF34" stop-opacity="0.045"/>
    </linearGradient>
    <linearGradient id="gm_border" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.58"/>
      <stop offset="36%" stop-color="#9D6BFF" stop-opacity="0.54"/>
      <stop offset="72%" stop-color="#34D399" stop-opacity="0.44"/>
      <stop offset="100%" stop-color="#C6FF34" stop-opacity="0.38"/>
    </linearGradient>
    <linearGradient id="gm_glint" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="22%" stop-color="#FFFFFF" stop-opacity="0.68"/>
      <stop offset="58%" stop-color="#C4B5FD" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="#C6FF34" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="hp_g" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#22C55E"/>
      <stop offset="100%" stop-color="#C6FF34"/>
    </linearGradient>
    <linearGradient id="mp_g" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#7F3AED"/>
      <stop offset="100%" stop-color="#C4B5FD"/>
    </linearGradient>
    <linearGradient id="boss_g" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#B8568C"/>
      <stop offset="100%" stop-color="#EAD292"/>
    </linearGradient>
    <linearGradient id="gm_bar_glint" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="50%" stop-color="#FFFFFF" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="#C6FF34" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="gm_sheen" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#C4B5FD" stop-opacity="0"/>
      <stop offset="48%" stop-color="#FFFFFF" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#C6FF34" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="gm_clip"><rect x="0" y="0" width="1200" height="456" rx="14"/></clipPath>
    <clipPath id="gm_stage_clip"><rect x="40" y="92" width="584" height="162" rx="11"/></clipPath>
    <clipPath id="gm_chr1_clip"><rect x="40" y="292" width="584" height="140" rx="11"/></clipPath>
    <clipPath id="gm_chr2_clip"><rect x="672" y="292" width="492" height="140" rx="11"/></clipPath>
    <clipPath id="ubel_av"><rect x="52" y="104" width="64" height="64" rx="8"/></clipPath>
    <clipPath id="spiegel_av"><rect x="548" y="104" width="64" height="64" rx="8"/></clipPath>
    <clipPath id="duel_well_clip"><rect x="44" y="294" width="572" height="136" rx="6"/></clipPath>
    <clipPath id="chest_well_clip"><rect x="676" y="294" width="480" height="136" rx="6"/></clipPath>
    <clipPath id="mimic_clip_0"><rect x="710" y="142" width="76" height="58" rx="6"/></clipPath>
    <clipPath id="mimic_clip_1"><rect x="880" y="142" width="76" height="58" rx="6"/></clipPath>
    <clipPath id="mimic_clip_2"><rect x="1048" y="142" width="76" height="58" rx="6"/></clipPath>
  </defs>

  <g clip-path="url(#gm_clip)">
    <rect x="0" y="0" width="1200" height="456" fill="url(#gm_bg)"/>
    ${GAME_GLASS_BG ? `<image href="${GAME_GLASS_BG}" x="0" y="0" width="1200" height="456" preserveAspectRatio="xMidYMid slice" opacity="0.46"/>` : ""}
    <rect x="0" y="0" width="1200" height="456" fill="url(#gm_orb1)"/>
    <rect x="0" y="0" width="1200" height="456" fill="url(#gm_orb2)"/>
    <rect x="0" y="0" width="1200" height="456" fill="url(#gm_orb3)"/>
    <polygon points="0,0 280,0 128,456 0,456" fill="#7F3AED" fill-opacity="0.09"/>
    <polygon points="944,0 1200,0 1200,320 1052,456" fill="#34D399" fill-opacity="0.05"/>
    <line x1="280" y1="0" x2="128" y2="456" stroke="#C4B5FD" stroke-opacity="0.16" stroke-width="0.8"/>
    <rect x="0" y="0" width="1200" height="456" fill="url(#gm_frost)"/>
    <line x1="18" y1="1.1" x2="760" y2="1.1" stroke="url(#gm_glint)" stroke-width="1.4"/>
    <!-- TOP DUNGEON EXPEDITION MAP & TELEMETRY BAR -->
    <polygon points="40,28 45,33 40,38 35,33" fill="#C6FF34"/>
    <text x="56" y="38" class="svg-display" font-size="17" fill="#F4F2EA">THE KING’S TOMB: DUNGEON TRIAL</text>

    <!-- 4-Chamber Dungeon Progression Nodes (x=428..758) -->
    ${mapSvg}

    <!-- Right Sibling Stats Parted by Vertical Hairlines -->
    <text x="916" y="38" text-anchor="end" class="svg-folio" font-size="14" fill="#C6FF34">${st.wins} Cleared</text>
    <line x1="930" y1="22" x2="930" y2="42" stroke="#7F3AED" stroke-opacity="0.34" stroke-width="1"/>
    <text x="1046" y="38" text-anchor="end" class="svg-folio" font-size="14" fill="#EAD292">${st.grimoiresFound} Grimoires</text>
    <line x1="1060" y1="22" x2="1060" y2="42" stroke="#7F3AED" stroke-opacity="0.34" stroke-width="1"/>
    <text x="1164" y="38" text-anchor="end" class="svg-folio" font-size="14" fill="#C4B5FD">Turn ${st.turn}</text>

    <line x1="36" y1="56" x2="1164" y2="56" stroke="#7F3AED" stroke-opacity="0.32" stroke-width="1"/>

    <!-- ================================================================== -->
    <!-- COLUMN I: SPIEGEL SANCTUARY DUEL OR GRAND ENDING EPILOGUE           -->
    <!-- ================================================================== -->
    <text x="40" y="80" class="svg-body" font-size="15" fill="${st.endingReached ? "#EAD292" : "#C6FF34"}">${st.endingReached ? "I. Epilogue: Serie’s First-Class Ceremony" : "I. Spiegel Sanctuary Duel"}</text>
    <text x="624" y="80" text-anchor="end" class="svg-folio" font-size="14" fill="${st.endingReached ? "#C6FF34" : bossStateCol}">${st.endingReached ? "First-Class Privilege Awarded" : `Next intent: ${xmlEsc(bossIntent)}`}</text>

    <!-- Smoked-Crystal Arena Stage -->
    <g clip-path="url(#gm_stage_clip)">
      <rect x="40" y="92" width="584" height="162" fill="url(#gm_pane_glass)"/>
      <g transform="skewX(-22)"><rect x="-120" y="88" width="120" height="170" fill="url(#gm_sheen)"><animate attributeName="x" values="-120;760;760" keyTimes="0;0.38;1" keySplines="0.4 0 0.2 1;0 0 1 1" calcMode="spline" dur="8.4s" repeatCount="indefinite"/></rect></g>
    </g>
    <rect x="40" y="92" width="584" height="162" rx="11" fill="none" stroke="url(#gm_border)" stroke-width="1"/>
    <line x1="56" y1="92.8" x2="420" y2="92.8" stroke="#FFFFFF" stroke-opacity="0.44" stroke-width="1.1"/>
    <rect x="52" y="92" width="76" height="1.5" rx="0.7" fill="#C6FF34" opacity="0.82"><animate attributeName="x" values="52;536;52" dur="6.2s" repeatCount="indefinite"/></rect>

    <!-- Ambient Dungeon Mana Particles -->
    ${renderAmbientParticles()}

    ${
      st.endingReached
        ? `
    <!-- GRAND ENDING SCENE: ÜBEL & SERIE IN THE CONTINENTAL MAGIC ASSOCIATION HALL -->
    <g data-act="stage0" style="cursor:pointer">
      <g>
        <animateTransform attributeName="transform" type="translate" values="0,0; 0,-2.5; 0,0" dur="3.0s" repeatCount="indefinite"/>
        ${ubelImg}
        <rect x="51" y="103" width="66" height="66" rx="8.5" fill="none" stroke="#E5C068" stroke-width="1.4"/>
      </g>
      <text x="126" y="120" class="svg-display-b" font-size="14" fill="#F4EFE6">Übel (FitzzXYZ)</text>
      <text x="126" y="139" class="svg-folio" font-size="13.5" fill="#9CC084">Certified First-Class Mage</text>
      <text x="126" y="157" class="svg-body" font-size="12.5" fill="#E5C068">Permanent Sever +${st.slashBonus}</text>

      <!-- Center Golden First-Class Certification Seal -->
      <circle cx="332" cy="144" r="32" fill="#E5C068" fill-opacity="0.1">
        <animate attributeName="r" values="26;36;26" dur="2.4s" repeatCount="indefinite"/>
      </circle>
      <circle cx="332" cy="144" r="28" fill="none" stroke="#E5C068" stroke-width="1.2" stroke-dasharray="5 3">
        <animateTransform attributeName="transform" type="rotate" from="0 332 144" to="360 332 144" dur="14s" repeatCount="indefinite"/>
      </circle>
      <polygon points="332,124 338,138 352,144 338,150 332,164 326,150 312,144 326,138" fill="#E5C068" fill-opacity="0.28" stroke="#E5C068" stroke-width="1.3"/>
      <text x="332" y="192" text-anchor="middle" class="svg-num" font-size="11.5" fill="#E5C068">S-RANK CLEAR</text>

      <!-- Right Portrait: Serie (The Living Grimoire) -->
      <g>
        <animateTransform attributeName="transform" type="translate" values="0,0; 0,-2.5; 0,0" dur="3.4s" repeatCount="indefinite"/>
        ${spiegelImg}
        <rect x="547" y="103" width="66" height="66" rx="8.5" fill="none" stroke="#E5C068" stroke-width="1.4"/>
      </g>
      <text x="536" y="120" text-anchor="end" class="svg-display-b" font-size="13.5" fill="#F4EFE6">Great Mage Serie</text>
      <text x="536" y="139" text-anchor="end" class="svg-folio" font-size="13.5" fill="#E5C068">The Living Grimoire</text>
      <text x="536" y="157" text-anchor="end" class="svg-body" font-size="12.5" fill="#9CC084">Privilege Bestowed</text>

      <!-- Epilogue Story Dialogue Banner Inside Stage -->
      <line x1="56" y1="204" x2="608" y2="204" stroke="#D4A843" stroke-opacity="0.22" stroke-width="1"/>
      <text x="332" y="224" text-anchor="middle" class="svg-folio" font-size="13.5" fill="#F4EFE6">“A First-Class Mage need only visualize victory. Speak your wish, Übel.” (Serie)</text>
      <text x="332" y="243" text-anchor="middle" class="svg-body" font-size="12.5" fill="#9CC084">King’s Tomb Conquered (${st.wins} Expeditions, ${st.grimoiresFound} Grimoires, ${st.mimicsTriggered} Mimics)</text>
    </g>`
        : `
    <!-- Left Combatant: Ubel (Animated Idle Breathing & First-Class Aura) -->
    <g data-act="ward" style="cursor:pointer">
      <g>
        <animateTransform attributeName="transform" type="translate" values="0,0; 0,-2.5; 0,0" dur="3.2s" calcMode="spline" keySplines="0.42 0 0.58 1; 0.42 0 0.58 1" repeatCount="indefinite"/>
        ${ubelImg}
        <rect x="51" y="103" width="66" height="66" rx="8.5" fill="none" stroke="#9CC084" stroke-width="1.1">
          <animate attributeName="stroke-opacity" values="0.3;0.85;0.3" dur="3.2s" repeatCount="indefinite"/>
        </rect>
      </g>
      <text x="126" y="120" class="svg-display-b" font-size="14" fill="#F4EFE6">Übel (FitzzXYZ)</text>
      <text x="126" y="139" class="svg-folio" font-size="13.5" fill="#9CC084">First-Class, +${st.slashBonus} sever</text>
      <text x="126" y="157" class="svg-body" font-size="12.5" fill="#E5C068">${st.wardActive ? "Ward lattice active" : st.empathy >= 3 ? "Empathy 3/3 ready" : "Reelseiden stance"}</text>
    </g>

    <text x="52" y="191" class="svg-body" font-size="13" fill="#9CC084">Vitality</text>
    <text x="264" y="191" text-anchor="end" class="svg-num" font-size="11.5" fill="#F4EFE6">${st.ubelHp} / ${st.ubelMaxHp}</text>
    ${ubelHpBar}

    <text x="52" y="225" class="svg-body" font-size="13" fill="#B399EE">Mana pool (+${st.mpRegen || 4}/turn)</text>
    <text x="264" y="225" text-anchor="end" class="svg-num" font-size="11.5" fill="#F4EFE6">${st.ubelMp} / ${st.ubelMaxMp}</text>
    ${ubelMpBar}

    <!-- Center Empathy Gauge & Astrolabe Spell Clash -->
    <g data-act="reelseiden" style="cursor:pointer">
      <text x="332" y="105" text-anchor="middle" class="svg-folio" font-size="12" fill="#E5C068">Empathy ${st.empathy || 0}/3</text>
      ${empathyRunes}
      ${clashArt}
    </g>

    <!-- Right Combatant: Spiegel Replica (Animated Idle / Charge / Sorganeil Bind) -->
    <g data-act="sorganeil" style="cursor:pointer">
      <g>
        ${bossIdleTransform}
        ${spiegelImg}
        ${bossBindOverlay}
      </g>
      <text x="530" y="120" text-anchor="end" class="svg-display-b" font-size="13.5" fill="#F4EFE6">${xmlEsc(boss.name)}</text>
      <text x="530" y="139" text-anchor="end" class="svg-folio" font-size="12.5" fill="#E5C068">${xmlEsc(boss.title)}</text>
      <text x="530" y="157" text-anchor="end" class="svg-body" font-size="12.5" fill="${bossStateCol}">Armor: ${Math.round(boss.armor * 100)}%</text>
    </g>

    <text x="400" y="191" class="svg-body" font-size="13" fill="#E5C068">Replica integrity</text>
    <text x="612" y="191" text-anchor="end" class="svg-num" font-size="11.5" fill="#F4EFE6">${st.bossHp} / ${st.bossMaxHp}</text>
    ${bossHpBar}

    <text x="400" y="225" class="svg-body" font-size="13" fill="#8E887A">Trait</text>
    <text x="612" y="225" text-anchor="end" class="svg-folio" font-size="12.5" fill="#C8C2B4">${xmlEsc(boss.trait)}</text>`
    }

    <!-- 4-Turn Tactical Timeline Strip -->
    <text x="40" y="276" class="svg-folio" font-size="13" fill="#8E887A">Recent casts:</text>
    <text x="136" y="276" class="svg-body" font-size="13" fill="#C8C2B4">${xmlEsc(hist[0] || "")}</text>
    <line x1="250" y1="264" x2="250" y2="280" stroke="#D4A843" stroke-opacity="0.22" stroke-width="1"/>
    <text x="264" y="276" class="svg-body" font-size="13" fill="#C8C2B4">${xmlEsc(hist[1] || "")}</text>
    <line x1="382" y1="264" x2="382" y2="280" stroke="#D4A843" stroke-opacity="0.22" stroke-width="1"/>
    <text x="396" y="276" class="svg-body" font-size="13" fill="#C8C2B4">${xmlEsc(hist[2] || "")}</text>
    <line x1="510" y1="264" x2="510" y2="280" stroke="#D4A843" stroke-opacity="0.22" stroke-width="1"/>
    <text x="524" y="276" class="svg-body" font-size="13" fill="#E5C068">${xmlEsc(hist[3] || "")}</text>

    <!-- Duel Chronicle Well (Smoked-Crystal Glass Pane, smart auto-fit prevents mid-word clipping) -->
    <g clip-path="url(#gm_chr1_clip)">
      <rect x="40" y="292" width="584" height="140" fill="url(#gm_pane_glass)"/>
      <g transform="skewX(-22)"><rect x="-120" y="288" width="120" height="148" fill="url(#gm_sheen)"><animate attributeName="x" values="-120;780;780" keyTimes="0;0.38;1" keySplines="0.4 0 0.2 1;0 0 1 1" calcMode="spline" dur="9.6s" begin="1.4s" repeatCount="indefinite"/></rect></g>
    </g>
    <rect x="40" y="292" width="584" height="140" rx="11" fill="none" stroke="url(#gm_border)" stroke-width="1"/>
    <line x1="56" y1="292.8" x2="420" y2="292.8" stroke="#FFFFFF" stroke-opacity="0.44" stroke-width="1.1"/>
    <g clip-path="url(#duel_well_clip)">
      <text x="56" y="316" class="svg-body" font-size="14" fill="#EAD292">Combat Chronicle &amp; Tactical Advisor</text>
      <text x="56" y="344" class="svg-body" font-size="${fitWellText(st.duelLog1, 76, 100).size}" fill="#F4F2EA">${xmlEsc(fitWellText(st.duelLog1, 76, 100).text)}</text>
      <text x="56" y="372" class="svg-folio" font-size="${fitWellText(st.duelLog2, 80, 104).size}" fill="#C6FF34">${xmlEsc(fitWellText(st.duelLog2, 80, 104).text)}</text>
      <line x1="56" y1="388" x2="608" y2="388" stroke="#7F3AED" stroke-opacity="0.24" stroke-width="1"/>
      <text x="56" y="412" class="svg-folio" font-size="${fitWellText(tipText, 80, 104).size}" fill="#EAD292">${xmlEsc(fitWellText(tipText, 80, 104).text)}</text>
    </g>

    <!-- Master Vertical Hairline Divider -->
    <line x1="648" y1="70" x2="648" y2="432" stroke="#7F3AED" stroke-opacity="0.32" stroke-width="1"/>

    <!-- ================================================================== -->
    <!-- COLUMN II: RELIQUARY APPRAISAL (x=672..1164)                        -->
    <!-- ================================================================== -->
    <text x="672" y="80" class="svg-body" font-size="15" fill="#EAD292">II. Frieren’s Reliquary Roulette</text>
    <text x="1164" y="80" text-anchor="end" class="svg-folio" font-size="14" fill="#C6FF34">2 Grimoires, 1 Mimic Trap per turn</text>

    ${renderReliquaryColumn(748, 102, "I", "West Coffer", st.chests[0], st.lastChestIdx === 0, 0)}
    <line x1="832" y1="106" x2="832" y2="242" stroke="#7F3AED" stroke-opacity="0.24" stroke-width="1"/>
    ${renderReliquaryColumn(918, 102, "II", "Sanctum Coffer", st.chests[1], st.lastChestIdx === 1, 1)}
    <line x1="1002" y1="106" x2="1002" y2="242" stroke="#7F3AED" stroke-opacity="0.24" stroke-width="1"/>
    ${renderReliquaryColumn(1086, 102, "III", "East Coffer", st.chests[2], st.lastChestIdx === 2, 2)}

    <!-- Equipped Relic & Collection Strip -->
    <line x1="672" y1="254" x2="1164" y2="254" stroke="#7F3AED" stroke-opacity="0.26" stroke-width="1"/>
    <text x="672" y="276" class="svg-folio" font-size="13.5" fill="#9E97B5">Attuned relic:</text>
    <text x="760" y="276" class="svg-body" font-size="14" fill="#EAD292">${xmlEsc(st.activeRelic || "Blue Moon Blossom (+8 MP/turn)")}</text>
    <text x="1164" y="276" text-anchor="end" class="svg-folio" font-size="13.5" fill="#C6FF34">${st.relicCount || 3} Folios Collected</text>

    <!-- Reliquary Appraisal Well (Smoked-Crystal Glass Pane, smart auto-fit prevents mid-word clipping) -->
    <g clip-path="url(#gm_chr2_clip)">
      <rect x="672" y="292" width="492" height="140" fill="url(#gm_pane_glass)"/>
      <g transform="skewX(-22)"><rect x="520" y="288" width="110" height="148" fill="url(#gm_sheen)"><animate attributeName="x" values="520;1290;1290" keyTimes="0;0.38;1" keySplines="0.4 0 0.2 1;0 0 1 1" calcMode="spline" dur="10.2s" begin="2.8s" repeatCount="indefinite"/></rect></g>
    </g>
    <rect x="672" y="292" width="492" height="140" rx="11" fill="none" stroke="url(#gm_border)" stroke-width="1"/>
    <line x1="688" y1="292.8" x2="1010" y2="292.8" stroke="#FFFFFF" stroke-opacity="0.44" stroke-width="1.1"/>
    <g clip-path="url(#chest_well_clip)">
      <text x="688" y="316" class="svg-body" font-size="14" fill="#C4B5FD">Reliquary Appraisal Ledger</text>
      <text x="688" y="344" class="svg-body" font-size="${fitWellText(st.chestLog1, 66, 86).size}" fill="#F4F2EA">${xmlEsc(fitWellText(st.chestLog1, 66, 86).text)}</text>
      <text x="688" y="372" class="svg-folio" font-size="${fitWellText(st.chestLog2, 68, 88).size}" fill="#D5CFE6">${xmlEsc(fitWellText(st.chestLog2, 68, 88).text)}</text>
      <line x1="688" y1="388" x2="1148" y2="388" stroke="#7F3AED" stroke-opacity="0.24" stroke-width="1"/>
      <text x="688" y="412" class="svg-folio" font-size="${fitWellText(`Resonance: ${st.activeRelicEffect || "Regenerates +8 MP after every turn."}`, 68, 88).size}" fill="#C6FF34">${xmlEsc(fitWellText(`Resonance: ${st.activeRelicEffect || "Regenerates +8 MP after every turn."}`, 68, 88).text)}</text>
    </g>
  </g>
  <rect x="0.6" y="0.6" width="1198.8" height="454.8" rx="13.4" fill="none" stroke="url(#gm_border)" stroke-width="1.2"/>
</svg>`;
}

export function buildStandaloneGameSvg(st: ArenaState): string {
  const raw = buildGameSvg(st);
  const styleBlock = `
    <style>
      ${FONT_FACE_CSS}
      .svg-display { font-family: 'Cinzel', Georgia, serif; font-weight: 600; }
      .svg-display-b { font-family: 'Cinzel', Georgia, serif; font-weight: 800; }
      .svg-body { font-family: 'Cormorant', Georgia, serif; font-weight: 600; }
      .svg-folio { font-family: 'CormorantItalic', Georgia, serif; font-style: italic; font-weight: 500; }
      .svg-num { font-family: 'Cinzel', Georgia, serif; font-weight: 800; font-variant-numeric: tabular-nums; }
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          animation-duration: 0.01ms !important;
          animation-iteration-count: 1 !important;
          transition-duration: 0.01ms !important;
        }
      }
    </style>`;
  return raw.replace("</defs>", `${styleBlock}\n  </defs>`);
}

function buildInteractiveConsoleHtml(svgContent: string, st: ArenaState): string {
  const boss = BOSS_ROSTER[st.stageIdx % BOSS_ROSTER.length];
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <meta name="description" content="Interactive Sousou no Frieren and Übel tactical grimoire duel and Frieren Mimic roulette mini-game for FitzzXYZ."/>
  <title>FitzzXYZ: The King’s Tomb &amp; Reliquary Trial</title>
  <style>
    /* Hallmark: v2.0.0 | theme: arcane-glass-fantasy (by request) | genre: atmospheric | shape: workbench | posture: full-palette | axis: left-biased | signature: frosted crystal spiegel duel and mimic roulette */
    /* critique: focus=the live crystal-framed SVG combat and reliquary board with visualization focus meter | hierarchy=status header -> frosted SVG stage -> visualization timing meter -> 6 translucent crystal spell and coffer controls | restraint=two static atmospheric emerald-gold blooms behind frosted smoked-glass panes with top specular bevels */
    /* Hallmark · dismissed 29 · semi-glass fantasy theme explicitly requested by user, using tinted emerald-slate frosted panes over two static atmospheric blooms */
    :root {
      --color-paper: #04050A;
      --color-paper-2: rgba(13, 10, 28, 0.62);
      --color-paper-3: rgba(22, 16, 44, 0.72);
      --color-glass-rim: rgba(196, 181, 253, 0.34);
      --color-glass-top: rgba(255, 255, 255, 0.30);
      --color-bloom-emerald: rgba(52, 211, 153, 0.16);
      --color-bloom-gold: rgba(127, 58, 237, 0.24);
      --color-ink: #F4F2EA;
      --color-ink-2: #D5CFE6;
      --color-muted: #9E97B5;
      --color-rule: rgba(196, 181, 253, 0.22);
      --color-rule-strong: rgba(198, 255, 52, 0.40);
      --color-accent: #C6FF34;
      --color-accent-ink: #04050A;
      --color-focus: #EAD292;
      --color-gold: #EAD292;
      --color-amethyst: #A855F7;
      --color-azure: #34D399;
      --color-terracotta: #E07A9A;
      --color-shadow: rgba(3, 2, 10, 0.66);
      --font-display: 'Cinzel', Georgia, serif;
      --font-body: 'Cormorant', Georgia, serif;
      --font-italic: 'CormorantItalic', Georgia, serif;
    }
    ${FONT_FACE_CSS}
    * { box-sizing: border-box; }
    ::selection {
      background-color: var(--color-accent);
      color: var(--color-accent-ink);
    }
    html {
      scrollbar-color: var(--color-muted) var(--color-paper);
      accent-color: var(--color-accent);
    }
    html, body {
      margin: 0;
      padding: 0;
      overflow-x: clip;
      background-color: var(--color-paper);
      color: var(--color-ink);
      font-family: var(--font-body);
      font-size: 16px;
      line-height: 1.5;
    }
    body {
      min-height: 100vh;
      padding: 24px 16px;
      background-image:
        radial-gradient(circle at 14% 16%, var(--color-bloom-emerald) 0%, transparent 28%),
        radial-gradient(circle at 86% 82%, var(--color-bloom-gold) 0%, transparent 26%);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    .wrap {
      width: 100%;
      max-width: 1160px;
      margin-inline: auto;
      display: flex;
      flex-direction: column;
      gap: 16px;
      align-items: flex-start;
    }
    .top-bar {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--color-rule);
    }
    .nav-actions {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .back-link,
    button.utility-btn {
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 16px;
      min-height: 40px;
      border-radius: 10px;
      text-decoration: none;
      background-color: var(--color-paper-2);
      backdrop-filter: blur(14px) saturate(130%);
      -webkit-backdrop-filter: blur(14px) saturate(130%);
      color: var(--color-ink);
      border: 1px solid var(--color-glass-rim);
      box-shadow: inset 0 1px 0 var(--color-glass-top);
      font-family: var(--font-body);
      font-size: 15px;
      font-weight: 600;
      white-space: nowrap;
      transition: border-color 120ms ease-out, background-color 120ms ease-out;
    }
    .back-link:hover,
    button.utility-btn:hover {
      border-color: var(--color-accent);
      background-color: var(--color-paper-3);
    }
    .back-link:focus-visible,
    button.utility-btn:focus-visible,
    button.grimoire-btn:focus-visible {
      outline: 2px solid var(--color-focus);
      outline-offset: 2px;
    }
    .status-strip {
      display: flex;
      align-items: center;
      gap: 16px;
      flex-wrap: wrap;
      font-family: var(--font-italic);
      font-style: italic;
      color: var(--color-ink-2);
      font-size: 16px;
    }
    .status-item {
      padding-left: 16px;
      border-left: 1px solid var(--color-rule);
    }
    .status-item:first-child {
      padding-left: 0;
      border-left: none;
    }
    #arena-box {
      position: relative;
      width: 100%;
      border-radius: 16px;
      box-shadow: 0 1px 2px var(--color-shadow);
      overflow: hidden;
      transition: transform 120ms ease-out;
    }
    .shake-hit {
      animation: combatShake 240ms cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
    }
    .shake-crit {
      animation: combatCritShake 360ms cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
    }
    @keyframes combatShake {
      0%, 100% { transform: translate3d(0, 0, 0); }
      20% { transform: translate3d(-4px, 2px, 0); }
      45% { transform: translate3d(4px, -2px, 0); }
      70% { transform: translate3d(-2px, 1px, 0); }
    }
    @keyframes combatCritShake {
      0%, 100% { transform: translate3d(0, 0, 0); }
      15% { transform: translate3d(-8px, 4px, 0); }
      35% { transform: translate3d(8px, -4px, 0); }
      55% { transform: translate3d(-5px, -2px, 0); }
      75% { transform: translate3d(4px, 2px, 0); }
    }
    .combat-float-popup {
      position: absolute;
      top: 38%;
      left: 28%;
      transform: translate(-50%, -50%);
      pointer-events: none;
      padding: 4px 12px;
      border-radius: 8px;
      background-color: var(--color-paper-2);
      border: 1px solid var(--color-gold);
      color: var(--color-gold);
      font-family: var(--font-display);
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0.04em;
      animation: popupFloat 760ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
    @keyframes popupFloat {
      0% { opacity: 0; transform: translate(-50%, 8px) scale(0.88); }
      22% { opacity: 1; transform: translate(-50%, -8px) scale(1.04); }
      100% { opacity: 0; transform: translate(-50%, -32px) scale(0.96); }
    }
    .story-bar-wrap {
      width: 100%;
      padding: 12px 16px;
      border-radius: 10px;
      background-color: var(--color-paper-2);
      backdrop-filter: blur(14px) saturate(130%);
      -webkit-backdrop-filter: blur(14px) saturate(130%);
      border: 1px solid var(--color-glass-rim);
      box-shadow: inset 0 1px 0 var(--color-glass-top);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }
    .story-chapter {
      font-family: var(--font-display);
      font-size: 14px;
      font-weight: 800;
      color: var(--color-gold);
      white-space: nowrap;
    }
    .story-line {
      flex: 1;
      min-width: 240px;
      font-family: var(--font-italic);
      font-style: italic;
      font-size: 15px;
      color: var(--color-ink);
    }
    .focus-bar-wrap {
      width: 100%;
      padding: 12px 16px;
      border-radius: 10px;
      background-color: var(--color-paper-2);
      backdrop-filter: blur(14px) saturate(130%);
      -webkit-backdrop-filter: blur(14px) saturate(130%);
      border: 1px solid var(--color-glass-rim);
      box-shadow: inset 0 1px 0 var(--color-glass-top);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }
    .focus-label {
      font-family: var(--font-body);
      font-size: 15px;
      font-weight: 600;
      color: var(--color-ink);
      white-space: nowrap;
    }
    .focus-track {
      position: relative;
      flex: 1;
      min-width: 200px;
      height: 12px;
      border-radius: 4px;
      background-color: var(--color-paper);
      overflow: hidden;
    }
    .focus-sweet {
      position: absolute;
      left: 38%;
      width: 24%;
      top: 0;
      bottom: 0;
      background-color: var(--color-rule-strong);
    }
    .focus-cursor {
      position: absolute;
      left: 0;
      top: 0;
      bottom: 0;
      width: 12px;
      border-radius: 4px;
      background-color: var(--color-gold);
      animation: focusSweep 2.2s linear infinite alternate;
    }
    @keyframes focusSweep {
      0% { transform: translateX(0); }
      100% { transform: translateX(var(--sweep-x, 520px)); }
    }
    .focus-hint {
      font-family: var(--font-italic);
      font-style: italic;
      font-size: 15px;
      color: var(--color-gold);
      white-space: nowrap;
    }
    .svg-display { font-family: var(--font-display); font-weight: 600; }
    .svg-display-b { font-family: var(--font-display); font-weight: 800; }
    .svg-body { font-family: var(--font-body); font-weight: 600; }
    .svg-folio { font-family: var(--font-italic); font-style: italic; font-weight: 500; }
    .svg-num { font-family: var(--font-display); font-weight: 800; font-variant-numeric: tabular-nums; }
    .control-grid {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 12px;
      width: 100%;
    }
    @media (max-width: 920px) { .control-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    @media (max-width: 520px) { .control-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    button.grimoire-btn {
      cursor: pointer;
      padding: 12px 16px;
      min-height: 48px;
      border-radius: 10px;
      background-color: var(--color-paper-2);
      backdrop-filter: blur(14px) saturate(130%);
      -webkit-backdrop-filter: blur(14px) saturate(130%);
      color: var(--color-ink);
      border: 1px solid var(--color-glass-rim);
      box-shadow: inset 0 1px 0 var(--color-glass-top);
      text-align: left;
      display: flex;
      flex-direction: column;
      gap: 4px;
      white-space: nowrap;
      transition: border-color 120ms ease-out, transform 120ms ease-out, background-color 120ms ease-out;
    }
    button.grimoire-btn:hover {
      transform: translateY(-1px);
      background-color: var(--color-paper-3);
      border-color: var(--color-gold);
    }
    button.grimoire-btn:active {
      transform: translateY(0);
    }
    button.grimoire-btn:disabled,
    button.grimoire-btn[aria-disabled="true"],
    button.utility-btn:disabled,
    button.utility-btn[aria-disabled="true"] {
      opacity: 0.55;
      cursor: not-allowed;
      transform: none;
    }
    .btn-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      width: 100%;
      gap: 8px;
    }
    .btn-title {
      font-family: var(--font-body);
      font-size: 16px;
      font-weight: 600;
      white-space: nowrap;
    }
    .btn-key {
      font-family: var(--font-body);
      font-size: 13px;
      color: var(--color-muted);
      border: 1px solid var(--color-rule);
      border-radius: 4px;
      padding: 0 8px;
      font-variant-numeric: tabular-nums;
    }
    .btn-sub {
      font-family: var(--font-italic);
      font-style: italic;
      font-size: 14px;
      color: var(--color-ink-2);
      white-space: nowrap;
    }
    .moss { color: var(--color-accent); }
    .amethyst { color: var(--color-amethyst); }
    .azure { color: var(--color-azure); }
    .gold { color: var(--color-gold); }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
      }
    }
  </style>
</head>
<body>
  <main class="wrap">
    <header class="top-bar">
      <div class="nav-actions">
        <a class="back-link" href="https://github.com/FitzzXYZ">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
          Return to FitzzXYZ Chronicle
        </a>
        <button type="button" class="utility-btn" id="rescue-btn" onclick="play('rescue')">
          Pull Frieren from Mimic (+25 MP)
        </button>
        <button type="button" class="utility-btn" id="ending-btn" onclick="play('ending')">
          Story Epilogue
        </button>
        <button type="button" class="utility-btn" id="sfx-btn" onclick="toggleSfx()">
          Spell Audio: On
        </button>
      </div>
      <div class="status-strip" role="status" aria-live="polite">
        <span class="status-item" id="st-stage">${xmlEsc(st.endingReached ? "Epilogue: Serie’s First-Class Ceremony" : `${boss.stage}: ${boss.name}`)}</span>
        <span class="status-item" id="st-relic">Relic: ${xmlEsc(st.activeRelic || "Blue Moon Blossom")}</span>
        <span class="status-item">Click SVG or press 1 to 6, F, E</span>
      </div>
    </header>

    <section class="story-bar-wrap" aria-label="First-Class Exam Story Chronicle">
      <span class="story-chapter" id="story-chapter">${xmlEsc(st.chapterTitle || boss.chapter)}</span>
      <span class="story-line" id="story-line">${xmlEsc(st.storyBanner || boss.storyLine)}</span>
    </section>

    <section id="arena-box" aria-label="Tactical Grimoire Arena">${svgContent}</section>

    <section class="focus-bar-wrap" aria-label="Visualization Focus Meter">
      <span class="focus-label">Übel’s Visualization Focus</span>
      <div class="focus-track" id="focus-track">
        <div class="focus-sweet" id="focus-sweet"></div>
        <div class="focus-cursor" id="focus-cursor"></div>
      </div>
      <span class="focus-hint" id="focus-hint">Time casts in the gold zone for 1.25x Pierce</span>
    </section>

    <nav class="control-grid" aria-label="Spellcraft and Reliquary Controls">
      <button type="button" class="grimoire-btn" onclick="play('reelseiden')">
        <span class="btn-head"><span class="btn-title"><span class="moss">I.</span> Reelseiden</span><span class="btn-key">1</span></span>
        <span class="btn-sub">Severing slash (15 MP)</span>
      </button>
      <button type="button" class="grimoire-btn" onclick="play('sorganeil')">
        <span class="btn-head"><span class="btn-title"><span class="amethyst">II.</span> Sorganeil</span><span class="btn-key">2</span></span>
        <span class="btn-sub">Sight-lock (2.2x next hit)</span>
      </button>
      <button type="button" class="grimoire-btn" onclick="play('ward')">
        <span class="btn-head"><span class="btn-title"><span class="azure">III.</span> Zoltraak Ward</span><span class="btn-key">3</span></span>
        <span class="btn-sub">Counter (+32 MP, +22 HP)</span>
      </button>
      <button type="button" class="grimoire-btn" onclick="play('chest1')">
        <span class="btn-head"><span class="btn-title"><span class="gold">I.</span> West Coffer</span><span class="btn-key">4</span></span>
        <span class="btn-sub">Appraise reliquary (99%)</span>
      </button>
      <button type="button" class="grimoire-btn" onclick="play('chest2')">
        <span class="btn-head"><span class="btn-title"><span class="gold">II.</span> Sanctum Coffer</span><span class="btn-key">5</span></span>
        <span class="btn-sub">Appraise reliquary (99%)</span>
      </button>
      <button type="button" class="grimoire-btn" onclick="play('chest3')">
        <span class="btn-head"><span class="btn-title"><span class="gold">III.</span> East Coffer</span><span class="btn-key">6</span></span>
        <span class="btn-sub">Appraise reliquary (99%)</span>
      </button>
    </nav>
  </main>
  <script>
    let busy = false;
    let sfxOn = true;
    let audioCtx = null;

    function toggleSfx() {
      sfxOn = !sfxOn;
      document.getElementById('sfx-btn').textContent = 'Spell Audio: ' + (sfxOn ? 'On' : 'Muted');
    }

    function playSpellSfx(move, isCrit) {
      if (!sfxOn) return;
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);

        if (move === 'reelseiden') {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(isCrit ? 680 : 520, now);
          osc.frequency.exponentialRampToValueAtTime(140, now + 0.16);
          gain.gain.setValueAtTime(0.12, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
          osc.start(now);
          osc.stop(now + 0.18);
        } else if (move === 'sorganeil') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(320, now);
          osc.frequency.exponentialRampToValueAtTime(640, now + 0.22);
          gain.gain.setValueAtTime(0.11, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
          osc.start(now);
          osc.stop(now + 0.25);
        } else if (move === 'ward' || move === 'rescue') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(440, now);
          osc.frequency.exponentialRampToValueAtTime(880, now + 0.2);
          gain.gain.setValueAtTime(0.1, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
          osc.start(now);
          osc.stop(now + 0.23);
        } else {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(587, now);
          osc.frequency.exponentialRampToValueAtTime(880, now + 0.18);
          gain.gain.setValueAtTime(0.09, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          osc.start(now);
          osc.stop(now + 0.21);
        }
      } catch {}
    }

    function checkFocusCrit() {
      try {
        const track = document.getElementById('focus-track').getBoundingClientRect();
        const cur = document.getElementById('focus-cursor').getBoundingClientRect();
        const pct = (cur.left + cur.width / 2 - track.left) / Math.max(1, track.width);
        return pct >= 0.34 && pct <= 0.66;
      } catch {
        return false;
      }
    }

    function bindSvgHotspots() {
      document.querySelectorAll('#arena-box [data-act]').forEach((el) => {
        el.onclick = () => play(el.getAttribute('data-act'));
      });
    }

    function syncSweepWidth() {
      const track = document.getElementById('focus-track');
      if (track) track.style.setProperty('--sweep-x', Math.max(120, track.clientWidth - 12) + 'px');
    }

    function spawnCombatPopup(move, isCrit, labelOverride) {
      const box = document.getElementById('arena-box');
      if (!box) return;
      box.classList.remove('shake-hit', 'shake-crit');
      void box.offsetWidth;
      box.classList.add(isCrit ? 'shake-crit' : 'shake-hit');

      const labels = {
        reelseiden: isCrit ? 'PERFECT SEVER 1.25X' : 'REELSEIDEN SLASH',
        sorganeil: isCrit ? 'OCULAR LOCK 2.2X' : 'SORGANEIL BIND',
        ward: 'HEXAGONAL WARD +32 MP',
        chest1: 'APPRAISING WEST I',
        chest2: 'APPRAISING SANCTUM II',
        chest3: 'APPRAISING EAST III',
        rescue: 'PULLED FRIEREN +25 MP',
        ending: 'FIRST-CLASS EPILOGUE'
      };
      const pop = document.createElement('div');
      pop.className = 'combat-float-popup';
      if (move && (move.startsWith('chest') || move === 'rescue')) {
        pop.style.left = '76%';
      }
      pop.textContent = labelOverride || labels[move] || 'ARCANE RESONANCE';
      box.appendChild(pop);
      setTimeout(() => { if (pop.parentNode) pop.parentNode.removeChild(pop); }, 780);
    }

    async function play(move) {
      if (busy) return;
      busy = true;
      const isCrit = checkFocusCrit();
      playSpellSfx(move, isCrit);
      const hint = document.getElementById('focus-hint');
      if (hint) {
        hint.textContent = isCrit ? 'Perfect Visualization (1.25x Pierce Activated)' : 'Standard Visualization Cast';
      }
      const btns = document.querySelectorAll('button.grimoire-btn, button.utility-btn');
      btns.forEach((b) => b.setAttribute('aria-disabled', 'true'));
      try {
        const r = await fetch('/api/game?act=' + move + '&crit=' + (isCrit ? '1' : '0') + '&json=1', { cache: 'no-store' });
        const data = await r.json();
        const box = document.getElementById('arena-box');
        box.innerHTML = data.svg;
        bindSvgHotspots();
        spawnCombatPopup(move, isCrit, data.popupText);
        if (data.stageText) document.getElementById('st-stage').textContent = data.stageText;
        if (data.relicText) document.getElementById('st-relic').textContent = 'Relic: ' + data.relicText;
        if (data.chapterTitle) document.getElementById('story-chapter').textContent = data.chapterTitle;
        if (data.storyBanner) document.getElementById('story-line').textContent = data.storyBanner;
      } finally {
        btns.forEach((b) => b.removeAttribute('aria-disabled'));
        busy = false;
      }
    }

    syncSweepWidth();
    window.addEventListener('resize', syncSweepWidth);
    bindSvgHotspots();
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const map = { '1': 'reelseiden', '2': 'sorganeil', '3': 'ward', '4': 'chest1', '5': 'chest2', '6': 'chest3', 'f': 'rescue', 'F': 'rescue', 'e': 'ending', 'E': 'ending', 'r': 'reset', 'R': 'reset' };
      if (map[e.key]) play(map[e.key]);
    });
  </script>
</body>
</html>`;
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
): Promise<VercelResponse> {
  const { state: st, storage: initialStorage } = await loadArenaState(createInitialState);
  const rawAct = req.query?.act;
  const act = typeof rawAct === "string" ? rawAct.trim().slice(0, 24) : "";
  const isCrit = req.query?.crit === "1";

  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate, max-age=0, s-maxage=0");
  res.setHeader("CDN-Cache-Control", "no-store");
  res.setHeader("Vercel-CDN-Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  if (act) {
    applyAction(st, act, isCrit);
    const savedStorage = await saveArenaState(st);
    res.setHeader("X-Fitzz-Storage", savedStorage);
    const boss = BOSS_ROSTER[st.stageIdx % BOSS_ROSTER.length];
    if (req.query?.json === "1") {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      const chestState = st.chests[st.lastChestIdx];
      let popupText = "";
      if (act === "ending" || st.endingReached) {
        popupText = "FIRST-CLASS EPILOGUE";
      } else if (act.startsWith("chest")) {
        popupText =
          chestState === "mimic"
            ? "1% MIMIC TRAP! -15 HP"
            : `${(st.activeRelicTier || "GRIMOIRE").toUpperCase()} FOUND`;
      } else if (act === "reelseiden" && st.lastDmg > 0) {
        popupText = `${isCrit ? "PERFECT SEVER " : "REELSEIDEN "}-${st.lastDmg} HP`;
      } else if (act === "sorganeil") {
        popupText = `SORGANEIL LOCK 2.2X (-${st.lastDmg || 18} HP)`;
      } else if (act === "ward") {
        popupText = `WARD COUNTER +22 HP`;
      } else if (act === "rescue") {
        popupText = "RESCUED FRIEREN +25 MP";
      } else if (act.startsWith("stage")) {
        popupText = boss.shortName.toUpperCase();
      }
      return res.status(200).send(
        JSON.stringify({
          svg: buildGameSvg(st),
          stageText: st.endingReached
            ? "Epilogue: Serie’s First-Class Ceremony"
            : `${boss.stage}: ${boss.name}`,
          relicText: st.activeRelic,
          chapterTitle: st.chapterTitle || boss.chapter,
          storyBanner: st.storyBanner || boss.storyLine,
          endingReached: Boolean(st.endingReached),
          storage: savedStorage,
          popupText,
        })
      );
    }
    if (req.query?.mode === "redirect") {
      res.setHeader("Location", "https://github.com/FitzzXYZ#arcane-trial-arena");
      return res.status(302).end();
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(buildInteractiveConsoleHtml(buildGameSvg(st), st));
  }

  res.setHeader("X-Fitzz-Storage", initialStorage);
  res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
  return res.status(200).send(buildStandaloneGameSvg(st));
}
