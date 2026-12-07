use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::env;
use std::time::Duration;
use vercel_runtime::{run, service_fn, Error, Request, Response, ResponseBody};

const ARENA_REDIS_KEY: &str = "fitzz:arena:v4";

#[derive(Debug, Clone, Copy, Serialize)]
struct BossSpec {
    stage: &'static str,
    name: &'static str,
    max_hp: u32,
    armor: f64,
}

const BOSS_ROSTER: [BossSpec; 4] = [
    BossSpec {
        stage: "Chamber I",
        name: "Spiegel: Übel Replica",
        max_hp: 160,
        armor: 0.0,
    },
    BossSpec {
        stage: "Chamber II",
        name: "Spiegel: Sense Replica",
        max_hp: 220,
        armor: 0.20,
    },
    BossSpec {
        stage: "Chamber III",
        name: "Spiegel: Lernen Replica",
        max_hp: 260,
        armor: 0.10,
    },
    BossSpec {
        stage: "Final Chamber",
        name: "Spiegel: Frieren",
        max_hp: 340,
        armor: 0.15,
    },
];

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RedisArenaState {
    #[serde(default)]
    stage_idx: usize,
    #[serde(default = "default_boss_hp")]
    boss_hp: u32,
    #[serde(default = "default_slash_bonus")]
    slash_bonus: u32,
    #[serde(default = "default_empathy")]
    empathy: u32,
    #[serde(default)]
    boss_bound: bool,
    #[serde(default = "default_turn")]
    turn: u32,
    #[serde(default)]
    ending_reached: bool,
}

fn default_boss_hp() -> u32 {
    108
}
fn default_slash_bonus() -> u32 {
    6
}
fn default_empathy() -> u32 {
    2
}
fn default_turn() -> u32 {
    12
}

impl Default for RedisArenaState {
    fn default() -> Self {
        Self {
            stage_idx: 0,
            boss_hp: default_boss_hp(),
            slash_bonus: default_slash_bonus(),
            empathy: default_empathy(),
            boss_bound: false,
            turn: default_turn(),
            ending_reached: false,
        }
    }
}

#[derive(Debug, Deserialize)]
struct UpstashGetEnvelope {
    result: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DamageBand {
    min: u32,
    avg: u32,
    max: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct OracleReport {
    runtime: &'static str,
    storage: String,
    stage: &'static str,
    boss_name: &'static str,
    boss_hp: u32,
    boss_max_hp: u32,
    boss_armor_pct: u32,
    slash_bonus: u32,
    empathy: u32,
    ending_reached: bool,
    standard_slash: DamageBand,
    perfect_bound_slash: DamageBand,
    empathy_true_cleave: DamageBand,
    turns_to_kill_standard: u32,
    turns_to_kill_optimal: u32,
    safe_coffer_pct: f64,
    mimic_trap_pct: f64,
    next_mimic_slot: &'static str,
    tactical_verdict: String,
}

fn parse_query(query: Option<&str>) -> HashMap<String, String> {
    let mut map = HashMap::new();
    let Some(q) = query else {
        return map;
    };
    for pair in q.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if !k.is_empty() {
                map.insert(k.to_string(), v.to_string());
            }
        }
    }
    map
}

async fn fetch_redis_state() -> (RedisArenaState, String) {
    let url = env::var("UPSTASH_REDIS_REST_URL")
        .or_else(|_| env::var("KV_REST_API_URL"))
        .unwrap_or_default();
    let token = env::var("UPSTASH_REDIS_REST_TOKEN")
        .or_else(|_| env::var("KV_REST_API_TOKEN"))
        .unwrap_or_default();

    let base = url.trim().trim_end_matches('/');
    let tok = token.trim();
    if base.is_empty() || tok.is_empty() {
        return (RedisArenaState::default(), "memory-fallback".to_string());
    }

    let client = match reqwest::Client::builder()
        .timeout(Duration::from_millis(2500))
        .build()
    {
        Ok(c) => c,
        Err(_) => return (RedisArenaState::default(), "memory-fallback".to_string()),
    };

    let endpoint = format!("{}/get/{}", base, ARENA_REDIS_KEY);
    let resp = match client.get(&endpoint).bearer_auth(tok).send().await {
        Ok(r) if r.status().is_success() => r,
        _ => return (RedisArenaState::default(), "memory-fallback".to_string()),
    };

    let env_body = match resp.json::<UpstashGetEnvelope>().await {
        Ok(e) => e,
        Err(_) => return (RedisArenaState::default(), "memory-fallback".to_string()),
    };

    match env_body.result {
        Some(raw) if !raw.is_empty() => match serde_json::from_str::<RedisArenaState>(&raw) {
            Ok(parsed) => (parsed, "upstash".to_string()),
            Err(_) => (RedisArenaState::default(), "memory-fallback".to_string()),
        },
        _ => (RedisArenaState::default(), "upstash-empty".to_string()),
    }
}

fn calc_reelseiden_dmg(
    slash_bonus: u32,
    roll: u32,
    armor: f64,
    bound: bool,
    crit: bool,
    empathy_max: bool,
) -> u32 {
    let base = (38 + slash_bonus + (roll % 16)) as f64;
    let armor_factor = if empathy_max || bound || crit {
        1.0
    } else {
        1.0 - armor
    };
    let bound_mult = if bound { 2.2 } else { 1.0 };
    let focus_mult = if crit { 1.25 } else { 1.0 };
    let empathy_bonus = if empathy_max { 35 } else { 0 };
    (base * armor_factor * bound_mult * focus_mult).round() as u32 + empathy_bonus
}

fn calc_band(slash_bonus: u32, armor: f64, bound: bool, crit: bool, empathy_max: bool) -> DamageBand {
    let min = calc_reelseiden_dmg(slash_bonus, 0, armor, bound, crit, empathy_max);
    let max = calc_reelseiden_dmg(slash_bonus, 15, armor, bound, crit, empathy_max);
    let mut sum: u32 = 0;
    for r in 0..16 {
        sum += calc_reelseiden_dmg(slash_bonus, r, armor, bound, crit, empathy_max);
    }
    let avg = (sum + 8) / 16;
    DamageBand { min, avg, max }
}

fn compute_oracle(state: &RedisArenaState, storage: String) -> OracleReport {
    let boss = BOSS_ROSTER[state.stage_idx % BOSS_ROSTER.len()];
    let boss_hp = if state.ending_reached {
        0
    } else {
        state.boss_hp.min(boss.max_hp)
    };
    let slash_bonus = state.slash_bonus.clamp(0, 42);
    let empathy = state.empathy.min(3);

    let standard = calc_band(slash_bonus, boss.armor, false, false, false);
    let perfect_bound = calc_band(slash_bonus, boss.armor, true, true, false);
    let empathy_true = calc_band(slash_bonus, boss.armor, true, true, true);

    let ttk_std = if boss_hp == 0 {
        0
    } else {
        boss_hp.div_ceil(standard.avg.max(1))
    };
    let ttk_opt = if boss_hp == 0 {
        0
    } else {
        boss_hp.div_ceil(empathy_true.avg.max(1))
    };

    let next_mimic_idx = (state.turn.saturating_add(1)) % 3;
    let next_mimic_slot = match next_mimic_idx {
        0 => "West Coffer I",
        1 => "Sanctum Coffer II",
        _ => "East Coffer III",
    };

    let tactical_verdict = if state.ending_reached {
        format!("Epilogue reached — NG+ ready with +{} Sever.", slash_bonus)
    } else if state.boss_bound && empathy >= 3 {
        format!(
            "LETHAL WINDOW: Cast Perfect Reelseiden now ({}–{} true dmg).",
            empathy_true.min, empathy_true.max
        )
    } else if boss.armor > 0.0 {
        format!(
            "Target holds {}% ward — bind with Sorganeil or Empathy 3/3.",
            (boss.armor * 100.0).round() as u32
        )
    } else {
        format!(
            "0% ward exposed — optimal execution clears in {} turn(s).",
            ttk_opt.max(1)
        )
    };

    OracleReport {
        runtime: "rust",
        storage,
        stage: boss.stage,
        boss_name: boss.name,
        boss_hp,
        boss_max_hp: boss.max_hp,
        boss_armor_pct: (boss.armor * 100.0).round() as u32,
        slash_bonus,
        empathy,
        ending_reached: state.ending_reached,
        standard_slash: standard,
        perfect_bound_slash: perfect_bound,
        empathy_true_cleave: empathy_true,
        turns_to_kill_standard: ttk_std,
        turns_to_kill_optimal: ttk_opt,
        safe_coffer_pct: 66.7,
        mimic_trap_pct: 33.3,
        next_mimic_slot,
        tactical_verdict,
    }
}

fn xml_escape(input: &str) -> String {
    input
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn render_svg(rep: &OracleReport) -> String {
    let storage_lbl = if rep.storage == "upstash" {
        "Upstash Redis synced"
    } else {
        "Deterministic fallback"
    };
    let storage_col = if rep.storage == "upstash" {
        "#C6FF34"
    } else {
        "#C4B5FD"
    };

    let boss_label = xml_escape(&format!("{} — {}", rep.stage, rep.boss_name));
    let verdict = xml_escape(&rep.tactical_verdict);
    let mimic_slot = xml_escape(rep.next_mimic_slot);

    let peak = rep.empathy_true_cleave.max.max(1) as f64;
    let std_w = ((rep.standard_slash.avg as f64 / peak) * 620.0).round() as u32;
    let bound_w = ((rep.perfect_bound_slash.avg as f64 / peak) * 620.0).round() as u32;
    let emp_w = ((rep.empathy_true_cleave.avg as f64 / peak) * 620.0).round() as u32;

    format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 192" width="100%" height="100%" role="img" aria-label="First-Class Combat Oracle — Rust Fluid Runtime">
  <defs>
    <filter id="rs_blur" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="24"/>
    </filter>
    <linearGradient id="rs_bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#04040A"/>
      <stop offset="50%" stop-color="#090716"/>
      <stop offset="100%" stop-color="#120B26"/>
    </linearGradient>
    <radialGradient id="rs_orb1" cx="84%" cy="18%" r="48%">
      <stop offset="0%" stop-color="#7F3AED" stop-opacity="0.40"/>
      <stop offset="100%" stop-color="#7F3AED" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="rs_orb2" cx="14%" cy="84%" r="48%">
      <stop offset="0%" stop-color="#34D399" stop-opacity="0.20"/>
      <stop offset="100%" stop-color="#34D399" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="rs_pane_glass" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.11"/>
      <stop offset="35%" stop-color="#C4B5FD" stop-opacity="0.05"/>
      <stop offset="70%" stop-color="#090717" stop-opacity="0.46"/>
      <stop offset="100%" stop-color="#34D399" stop-opacity="0.06"/>
    </linearGradient>
    <linearGradient id="rs_frost" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.075"/>
      <stop offset="42%" stop-color="#C4B5FD" stop-opacity="0.025"/>
      <stop offset="100%" stop-color="#C6FF34" stop-opacity="0.04"/>
    </linearGradient>
    <linearGradient id="rs_rim" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.60"/>
      <stop offset="34%" stop-color="#9D6BFF" stop-opacity="0.54"/>
      <stop offset="68%" stop-color="#34D399" stop-opacity="0.44"/>
      <stop offset="100%" stop-color="#C6FF34" stop-opacity="0.38"/>
    </linearGradient>
    <linearGradient id="rs_glint" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="22%" stop-color="#FFFFFF" stop-opacity="0.68"/>
      <stop offset="58%" stop-color="#C4B5FD" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="#C6FF34" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="rs_shimmer" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#F4F2EA" stop-opacity="0"/>
      <stop offset="50%" stop-color="#FFFFFF" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#F4F2EA" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="rs_clip"><rect x="0" y="0" width="1200" height="192" rx="14"/></clipPath>
    <clipPath id="rs_p1"><rect x="20" y="46" width="664" height="132" rx="12"/></clipPath>
    <clipPath id="rs_p2"><rect x="698" y="46" width="482" height="132" rx="12"/></clipPath>
    <clipPath id="rs_b1"><rect x="38" y="103" width="{std_w}" height="6" rx="3"/></clipPath>
    <clipPath id="rs_b2"><rect x="38" y="135" width="{bound_w}" height="6" rx="3"/></clipPath>
    <clipPath id="rs_b3"><rect x="38" y="167" width="{emp_w}" height="6" rx="3"/></clipPath>
    <style>
      .r-title {{ font-family: 'Cinzel', Georgia, serif; font-weight: 600; }}
      .r-num {{ font-family: 'Cinzel', Georgia, serif; font-weight: 800; font-variant-numeric: tabular-nums; }}
      .r-body {{ font-family: 'Cormorant Garamond', Georgia, serif; font-weight: 600; }}
      .r-it {{ font-family: 'Cormorant Garamond', Georgia, serif; font-style: italic; font-weight: 500; }}
      .r-mono {{ font-family: ui-monospace, 'JetBrains Mono', monospace; font-weight: 600; font-variant-numeric: tabular-nums; }}
      @media (prefers-reduced-motion: reduce) {{ * {{ animation: none !important; transition: none !important; }} }}
    </style>
  </defs>

  <g clip-path="url(#rs_clip)">
    <rect x="0" y="0" width="1200" height="192" fill="url(#rs_bg)"/>
    <g filter="url(#rs_blur)">
      <ellipse cx="960" cy="64" rx="170" ry="62" fill="#7F3AED" fill-opacity="0.44"/>
      <ellipse cx="420" cy="144" rx="190" ry="56" fill="#22C55E" fill-opacity="0.22"/>
      <ellipse cx="160" cy="56" rx="150" ry="54" fill="#A855F7" fill-opacity="0.30"/>
    </g>
    <rect x="0" y="0" width="1200" height="192" fill="url(#rs_orb1)"/>
    <rect x="0" y="0" width="1200" height="192" fill="url(#rs_orb2)"/>
    <!-- Subtle Atmospheric Twilight Mountain Horizon Behind Frosted Panes -->
    <path d="M 0 192 L 0 124 Q 200 92 410 130 T 820 108 T 1200 132 L 1200 192 Z" fill="#1F123A" fill-opacity="0.46"><animate attributeName="fill-opacity" values="0.34;0.58;0.34" dur="7.8s" repeatCount="indefinite"/></path>
    <path d="M 0 192 L 0 156 Q 280 124 560 150 T 1010 132 L 1200 148 L 1200 192 Z" fill="#0B091A" fill-opacity="0.62"/>
    <circle cx="144" cy="180" r="1.6" fill="#C6FF34" opacity="0"><animate attributeName="cy" values="180;22" dur="6.8s" begin="1.1s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.82;0" dur="6.8s" begin="1.1s" repeatCount="indefinite"/></circle>
    <circle cx="430" cy="182" r="1.5" fill="#34D399" opacity="0"><animate attributeName="cy" values="182;24" dur="7.4s" begin="2.0s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.78;0" dur="7.4s" begin="2.0s" repeatCount="indefinite"/></circle>
    <circle cx="691" cy="180" r="1.6" fill="#C4B5FD" opacity="0"><animate attributeName="cy" values="180;24" dur="6.6s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.86;0" dur="6.6s" repeatCount="indefinite"/></circle>
    <circle cx="964" cy="182" r="1.5" fill="#C6FF34" opacity="0"><animate attributeName="cy" values="182;26" dur="7.0s" begin="2.8s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.84;0" dur="7.0s" begin="2.8s" repeatCount="indefinite"/></circle>
    <polygon points="888,0 1200,0 1200,192 1004,192" fill="#7F3AED" fill-opacity="0.09"/>
    <polygon points="0,52 164,0 248,192 0,192" fill="#34D399" fill-opacity="0.055"/>
    <rect x="0" y="0" width="1200" height="192" fill="url(#rs_frost)"/>
    <line x1="18" y1="1.1" x2="760" y2="1.1" stroke="url(#rs_glint)" stroke-width="1.4"/>

    <!-- Editorial Header Bar -->
    <text x="28" y="31" class="r-title" font-size="15.5" fill="#F4F2EA">First-Class Combat Oracle</text>
    <text x="268" y="31" class="r-it" font-size="14" fill="#C4B5FD">Rust Fluid Runtime probability engine</text>
    <rect x="1008" y="14" width="168" height="22" rx="11" fill="url(#rs_pane_glass)" stroke="#C4B5FD" stroke-opacity="0.32" stroke-width="0.9"/>
    <text x="1092" y="29" text-anchor="middle" class="r-mono" font-size="10.8" fill="{storage_col}">{storage_lbl}</text>

    <!-- Floating Frosted Glass Pane I (Left 56% Reelseiden Damage Spectrum) -->
    <rect x="20" y="48" width="664" height="132" rx="12" fill="#020108" fill-opacity="0.46"/>
    <g clip-path="url(#rs_p1)">
      <rect x="20" y="46" width="664" height="132" fill="url(#rs_pane_glass)"/>
      <g transform="skewX(-22)"><rect x="-140" y="40" width="130" height="145" fill="url(#rs_shimmer)" opacity="0.24"><animate attributeName="x" values="-140;790;790" keyTimes="0;0.38;1" keySplines="0.4 0 0.2 1;0 0 1 1" calcMode="spline" dur="8.0s" repeatCount="indefinite"/></rect></g>
    </g>
    <rect x="20" y="46" width="664" height="132" rx="12" fill="none" stroke="url(#rs_rim)" stroke-width="1.05"/>
    <line x1="36" y1="46.8" x2="510" y2="46.8" stroke="#FFFFFF" stroke-opacity="0.52" stroke-width="1.2"/>
    <rect x="34" y="46" width="76" height="1.5" rx="0.7" fill="#C6FF34" opacity="0.82"><animate attributeName="x" values="34;588;34" dur="6.4s" repeatCount="indefinite"/></rect>
    <text x="38" y="70" class="r-body" font-size="15.5" fill="#F4F2EA">{boss_label}</text>
    <text x="664" y="70" text-anchor="end" class="r-mono" font-size="11.2" fill="#D5CFE6">HP {boss_hp}/{boss_max_hp} | Ward {armor}% | Empathy {empathy}/3</text>

    <text x="38" y="96" class="r-body" font-size="13.5" fill="#D5CFE6">Standard Reelseiden (+{slash_bonus} sever)</text>
    <text x="664" y="96" text-anchor="end" class="r-mono" font-size="11.2" fill="#C6FF34">{std_min}–{std_max} dmg (avg {std_avg})</text>
    <rect x="38" y="103" width="620" height="6" rx="3" fill="#120E24" fill-opacity="0.85"/>
    <rect x="38" y="103" width="{std_w}" height="6" rx="3" fill="#C6FF34"/>
    <g clip-path="url(#rs_b1)"><rect x="-40" y="102" width="90" height="8" fill="url(#rs_shimmer)"><animate attributeName="x" values="-40;680;680" keyTimes="0;0.55;1" dur="4.0s" repeatCount="indefinite"/></rect></g>

    <text x="38" y="128" class="r-body" font-size="13.5" fill="#D5CFE6">Sorganeil 2.2x sight-lock + Perfect Sever</text>
    <text x="664" y="128" text-anchor="end" class="r-mono" font-size="11.2" fill="#C4B5FD">{bnd_min}–{bnd_max} dmg</text>
    <rect x="38" y="135" width="620" height="6" rx="3" fill="#120E24" fill-opacity="0.85"/>
    <rect x="38" y="135" width="{bound_w}" height="6" rx="3" fill="#7F3AED"/>
    <g clip-path="url(#rs_b2)"><rect x="-40" y="134" width="90" height="8" fill="url(#rs_shimmer)"><animate attributeName="x" values="-40;680;680" keyTimes="0;0.55;1" dur="4.4s" begin="1.1s" repeatCount="indefinite"/></rect></g>

    <text x="38" y="160" class="r-body" font-size="13.5" fill="#34D399">Empathy 3/3 true cleave (ignores armor ward)</text>
    <text x="664" y="160" text-anchor="end" class="r-mono" font-size="11.2" fill="#34D399">{emp_min}–{emp_max} dmg</text>
    <rect x="38" y="167" width="620" height="6" rx="3" fill="#120E24" fill-opacity="0.85"/>
    <rect x="38" y="167" width="{emp_w}" height="6" rx="3" fill="#34D399"/>
    <g clip-path="url(#rs_b3)"><rect x="-40" y="166" width="90" height="8" fill="url(#rs_shimmer)"><animate attributeName="x" values="-40;680;680" keyTimes="0;0.55;1" dur="4.8s" begin="2.2s" repeatCount="indefinite"/></rect></g>

    <!-- Floating Frosted Glass Pane II (Right 41% Lethal Forecast & Mimic Aura) -->
    <rect x="698" y="48" width="482" height="132" rx="12" fill="#020108" fill-opacity="0.46"/>
    <g clip-path="url(#rs_p2)">
      <rect x="698" y="46" width="482" height="132" fill="url(#rs_pane_glass)"/>
      <g transform="skewX(-22)"><rect x="540" y="40" width="120" height="145" fill="url(#rs_shimmer)" opacity="0.22"><animate attributeName="x" values="540;1290;1290" keyTimes="0;0.38;1" keySplines="0.4 0 0.2 1;0 0 1 1" calcMode="spline" dur="9.0s" begin="1.8s" repeatCount="indefinite"/></rect></g>
    </g>
    <rect x="698" y="46" width="482" height="132" rx="12" fill="none" stroke="url(#rs_rim)" stroke-width="1.05"/>
    <line x1="714" y1="46.8" x2="1060" y2="46.8" stroke="#FFFFFF" stroke-opacity="0.52" stroke-width="1.2"/>
    <rect x="712" y="46" width="64" height="1.5" rx="0.7" fill="#C4B5FD" opacity="0.80"><animate attributeName="x" values="712;1102;712" dur="6.2s" begin="1.1s" repeatCount="indefinite"/></rect>
    <circle cx="722" cy="68" r="3.2" fill="#C6FF34"><animate attributeName="opacity" values="0.35;1;0.35" dur="1.8s" repeatCount="indefinite"/></circle>
    <circle cx="722" cy="68" r="3.2" fill="none" stroke="#C6FF34" stroke-width="0.9"><animate attributeName="r" values="3.2;9;3.2" dur="2.1s" repeatCount="indefinite"/><animate attributeName="stroke-opacity" values="0.75;0;0.75" dur="2.1s" repeatCount="indefinite"/></circle>
    <text x="732" y="72" class="r-body" font-size="13.5" fill="#EAD292">Lethal forecast</text>
    <text x="1160" y="72" text-anchor="end" class="r-mono" font-size="11.2" fill="#C4B5FD">Standard rotation: {ttk_std} turns</text>
    <text x="716" y="109" class="r-num" font-size="31" fill="#F4F2EA">{ttk_opt} <tspan class="r-it" font-size="15" fill="#C6FF34">optimal turns to shatter</tspan></text>

    <line x1="716" y1="123" x2="1160" y2="123" stroke="#7F3AED" stroke-opacity="0.28" stroke-width="1"/>
    <text x="716" y="145" class="r-body" font-size="13.5" fill="#C4B5FD">Mimic trap risk ({mimic_pct:.1}%): <tspan class="r-mono" font-size="11.2" fill="#EAD292">{mimic_slot}</tspan></text>
    <text x="716" y="166" class="r-it" font-size="13" fill="#34D399">{verdict}</text>
  </g>
  <rect x="0.6" y="0.6" width="1198.8" height="190.8" rx="13.4" fill="none" stroke="url(#rs_rim)" stroke-width="1.2"/>
</svg>"##,
        storage_col = storage_col,
        storage_lbl = storage_lbl,
        boss_label = boss_label,
        boss_hp = rep.boss_hp,
        boss_max_hp = rep.boss_max_hp,
        armor = rep.boss_armor_pct,
        empathy = rep.empathy,
        verdict = verdict,
        slash_bonus = rep.slash_bonus,
        std_min = rep.standard_slash.min,
        std_max = rep.standard_slash.max,
        std_avg = rep.standard_slash.avg,
        std_w = std_w.min(620),
        bnd_min = rep.perfect_bound_slash.min,
        bnd_max = rep.perfect_bound_slash.max,
        bound_w = bound_w.min(620),
        emp_min = rep.empathy_true_cleave.min,
        emp_max = rep.empathy_true_cleave.max,
        emp_w = emp_w.min(620),
        ttk_opt = rep.turns_to_kill_optimal,
        ttk_std = rep.turns_to_kill_standard,
        mimic_pct = rep.mimic_trap_pct,
        mimic_slot = mimic_slot,
    )
}

async fn handler(req: Request) -> Result<Response<ResponseBody>, Error> {
    let query = parse_query(req.uri().query());
    let (mut state, storage) = fetch_redis_state().await;

    if let Some(st) = query.get("stage").and_then(|v| v.parse::<usize>().ok()) {
        state.stage_idx = st % BOSS_ROSTER.len();
        state.boss_hp = BOSS_ROSTER[state.stage_idx].max_hp;
        state.ending_reached = false;
    }
    if let Some(sb) = query.get("slash").and_then(|v| v.parse::<u32>().ok()) {
        state.slash_bonus = sb.clamp(0, 42);
    }
    if let Some(emp) = query.get("empathy").and_then(|v| v.parse::<u32>().ok()) {
        state.empathy = emp.min(3);
    }

    let report = compute_oracle(&state, storage);
    let wants_json = query.get("format").map(|s| s == "json").unwrap_or(false);

    if wants_json {
        let body = serde_json::to_string(&report)?;
        let res = Response::builder()
            .status(200)
            .header("Content-Type", "application/json; charset=utf-8")
            .header(
                "Cache-Control",
                "no-cache, no-store, must-revalidate, max-age=0, s-maxage=0",
            )
            .header("CDN-Cache-Control", "no-store")
            .header("Vercel-CDN-Cache-Control", "no-store")
            .body(ResponseBody::from(body))?;
        return Ok(res);
    }

    let svg = render_svg(&report);
    let res = Response::builder()
        .status(200)
        .header("Content-Type", "image/svg+xml; charset=utf-8")
        .header(
            "Cache-Control",
            "no-cache, no-store, must-revalidate, max-age=0, s-maxage=0",
        )
        .header("CDN-Cache-Control", "no-store")
        .header("Vercel-CDN-Cache-Control", "no-store")
        .body(ResponseBody::from(svg))?;
    Ok(res)
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    let service = service_fn(handler);
    run(service).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_armor_and_empathy_damage_projection() {
        let state = RedisArenaState {
            stage_idx: 1, // Sense Replica (220 HP, 20% armor)
            boss_hp: 220,
            slash_bonus: 6,
            empathy: 3,
            boss_bound: true,
            turn: 12,
            ending_reached: false,
        };
        let rep = compute_oracle(&state, "memory-fallback".to_string());
        assert_eq!(rep.boss_armor_pct, 20);
        // Min standard slash: round((38 + 6 + 0) * 0.8) = round(35.2) = 35
        assert_eq!(rep.standard_slash.min, 35);
        // Min Empathy + Bound + Crit: round(44 * 1.0 * 2.2 * 1.25) + 35 = 121 + 35 = 156
        assert_eq!(rep.empathy_true_cleave.min, 156);
        assert_eq!(rep.next_mimic_slot, "Sanctum Coffer II");
        assert!(rep.tactical_verdict.contains("LETHAL WINDOW"));
    }

    #[test]
    fn test_svg_rendering_and_xml_escape() {
        let state = RedisArenaState::default();
        let rep = compute_oracle(&state, "upstash".to_string());
        let svg = render_svg(&rep);
        assert!(svg.starts_with("<svg "));
        assert!(svg.ends_with("</svg>"));
        assert!(svg.contains("Upstash Redis synced"));
        assert_eq!(xml_escape("A & <B> \"C\""), "A &amp; &lt;B&gt; &quot;C&quot;");
    }

    #[test]
    fn test_query_parser() {
        let q = parse_query(Some("format=json&stage=3&slash=18"));
        assert_eq!(q.get("format").map(String::as_str), Some("json"));
        assert_eq!(q.get("stage").map(String::as_str), Some("3"));
        assert_eq!(q.get("slash").map(String::as_str), Some("18"));
    }
}
