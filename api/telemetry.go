package handler

import (
	"context"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"math"
	"net/http"
	"os"
	"strings"
	"time"
)

const ArenaRedisKey = "fitzz:arena:v4"

type ArenaSnapshot struct {
	UbelHP          int    `json:"ubelHp"`
	UbelMaxHP       int    `json:"ubelMaxHp"`
	UbelMP          int    `json:"ubelMp"`
	UbelMaxMP       int    `json:"ubelMaxMp"`
	SlashBonus      int    `json:"slashBonus"`
	StageIdx        int    `json:"stageIdx"`
	BossHP          int    `json:"bossHp"`
	BossMaxHP       int    `json:"bossMaxHp"`
	EndingReached   bool   `json:"endingReached"`
	FrierenTrapped  bool   `json:"frierenTrapped"`
	ChapterTitle    string `json:"chapterTitle"`
	ActiveRelic     string `json:"activeRelic"`
	Wins            int    `json:"wins"`
	GrimoiresFound  int    `json:"grimoiresFound"`
	MimicsTriggered int    `json:"mimicsTriggered"`
	RescuesCount    int    `json:"rescuesCount"`
	Turn            int    `json:"turn"`
	UpdatedAt       string `json:"updatedAt"`
}

type TelemetryReport struct {
	Runtime       string        `json:"runtime"`
	Storage       string        `json:"storage"`
	ActiveChamber string        `json:"activeChamber"`
	Appraisals    int           `json:"appraisals"`
	GrimoireRate  float64       `json:"grimoireRate"`
	MimicRate     float64       `json:"mimicRate"`
	Snapshot      ArenaSnapshot `json:"snapshot"`
}

type upstashGetResponse struct {
	Result *string `json:"result"`
}

var chamberNames = [4]string{
	"I. Übel Replica",
	"II. Sense Replica",
	"III. Lernen Replica",
	"IV. Spiegel Frieren",
}

func DefaultSnapshot() ArenaSnapshot {
	return ArenaSnapshot{
		UbelHP:          100,
		UbelMaxHP:       100,
		UbelMP:          88,
		UbelMaxMP:       100,
		SlashBonus:      6,
		StageIdx:        0,
		BossHP:          108,
		BossMaxHP:       160,
		EndingReached:   false,
		FrierenTrapped:  false,
		ChapterTitle:    "Act I: The Mirror in the Torchlight",
		ActiveRelic:     "Blue Moon Blossom (+8 MP/turn)",
		Wins:            14,
		GrimoiresFound:  24,
		MimicsTriggered: 9,
		RescuesCount:    6,
		Turn:            12,
		UpdatedAt:       "",
	}
}

func resolveUpstashEnv() (string, string) {
	url := strings.TrimSpace(os.Getenv("UPSTASH_REDIS_REST_URL"))
	if url == "" {
		url = strings.TrimSpace(os.Getenv("KV_REST_API_URL"))
	}
	token := strings.TrimSpace(os.Getenv("UPSTASH_REDIS_REST_TOKEN"))
	if token == "" {
		token = strings.TrimSpace(os.Getenv("KV_REST_API_TOKEN"))
	}
	return strings.TrimRight(url, "/"), token
}

func FetchSnapshot(ctx context.Context, client *http.Client, baseURL, token string) (ArenaSnapshot, string) {
	snap := DefaultSnapshot()
	if baseURL == "" || token == "" {
		return snap, "memory-fallback"
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, baseURL+"/get/"+ArenaRedisKey, nil)
	if err != nil {
		return snap, "memory-fallback"
	}
	req.Header.Set("Authorization", "Bearer "+token)

	resp, err := client.Do(req)
	if err != nil {
		return snap, "memory-fallback"
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return snap, "memory-fallback"
	}

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 1<<18))
	if err != nil {
		return snap, "memory-fallback"
	}

	var envelope upstashGetResponse
	if err := json.Unmarshal(raw, &envelope); err != nil || envelope.Result == nil || *envelope.Result == "" {
		return snap, "upstash-empty"
	}

	if err := json.Unmarshal([]byte(*envelope.Result), &snap); err != nil {
		return DefaultSnapshot(), "memory-fallback"
	}
	if snap.BossMaxHP <= 0 {
		snap.BossMaxHP = 160
	}
	if snap.UbelMaxHP <= 0 {
		snap.UbelMaxHP = 100
	}
	return snap, "upstash"
}

func BuildReport(snap ArenaSnapshot, storage string) TelemetryReport {
	appraisals := snap.GrimoiresFound + snap.MimicsTriggered
	grimoireRate := 0.0
	mimicRate := 0.0
	if appraisals > 0 {
		grimoireRate = math.Round((float64(snap.GrimoiresFound)/float64(appraisals))*1000) / 10
		mimicRate = math.Round((float64(snap.MimicsTriggered)/float64(appraisals))*1000) / 10
	}

	chamber := "V. Epilogue · Serie"
	if !snap.EndingReached {
		idx := snap.StageIdx
		if idx < 0 {
			idx = 0
		}
		chamber = chamberNames[idx%len(chamberNames)]
	}

	return TelemetryReport{
		Runtime:       "go",
		Storage:       storage,
		ActiveChamber: chamber,
		Appraisals:    appraisals,
		GrimoireRate:  grimoireRate,
		MimicRate:     mimicRate,
		Snapshot:      snap,
	}
}

func clampPct(val, maxVal int) float64 {
	if maxVal <= 0 {
		return 0
	}
	p := float64(val) / float64(maxVal)
	if p < 0 {
		return 0
	}
	if p > 1 {
		return 1
	}
	return p
}

func RenderSVG(rep TelemetryReport) string {
	s := rep.Snapshot
	storageBadge := "Upstash Redis (iad1)"
	storageCol := "#C6FF34"
	if rep.Storage != "upstash" {
		storageBadge = "Memory Fallback"
		storageCol = "#EAD292"
	}

	const barMaxW = 684.0
	grimBarW := int(math.Round(clampPct(s.GrimoiresFound, maxInt(1, rep.Appraisals)) * barMaxW))
	mimicBarW := int(math.Round(clampPct(s.MimicsTriggered, maxInt(1, rep.Appraisals)) * barMaxW))
	bossBarW := int(math.Round(clampPct(s.BossHP, maxInt(1, s.BossMaxHP)) * barMaxW))

	statusNote := fmt.Sprintf("Sever +%d active", s.SlashBonus)
	if s.EndingReached {
		statusNote = fmt.Sprintf("First-Class Privilege granted (+%d Sever)", s.SlashBonus)
	} else if s.FrierenTrapped {
		statusNote = "Frieren trapped inside a Mimic coffer"
	}

	chamberEsc := html.EscapeString(rep.ActiveChamber)
	relicEsc := html.EscapeString(truncate(s.ActiveRelic, 29))
	statusEsc := html.EscapeString(truncate(statusNote, 42))

	return fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 184" width="100%%" height="100%%" role="img" aria-label="Global Dungeon Telemetry — Go Serverless Ledger">
  <defs>
    <filter id="go_blur" x="-20%%" y="-20%%" width="140%%" height="140%%">
      <feGaussianBlur stdDeviation="24"/>
    </filter>
    <linearGradient id="go_bg" x1="0%%" y1="0%%" x2="100%%" y2="100%%">
      <stop offset="0%%" stop-color="#04040A"/>
      <stop offset="50%%" stop-color="#090716"/>
      <stop offset="100%%" stop-color="#120B26"/>
    </linearGradient>
    <radialGradient id="go_orb1" cx="14%%" cy="18%%" r="46%%">
      <stop offset="0%%" stop-color="#7F3AED" stop-opacity="0.40"/>
      <stop offset="100%%" stop-color="#7F3AED" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="go_orb2" cx="88%%" cy="84%%" r="46%%">
      <stop offset="0%%" stop-color="#34D399" stop-opacity="0.20"/>
      <stop offset="100%%" stop-color="#34D399" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="go_pane_glass" x1="0%%" y1="0%%" x2="100%%" y2="100%%">
      <stop offset="0%%" stop-color="#FFFFFF" stop-opacity="0.11"/>
      <stop offset="35%%" stop-color="#C4B5FD" stop-opacity="0.05"/>
      <stop offset="70%%" stop-color="#090717" stop-opacity="0.46"/>
      <stop offset="100%%" stop-color="#34D399" stop-opacity="0.06"/>
    </linearGradient>
    <linearGradient id="go_frost" x1="0%%" y1="0%%" x2="100%%" y2="100%%">
      <stop offset="0%%" stop-color="#FFFFFF" stop-opacity="0.075"/>
      <stop offset="40%%" stop-color="#C4B5FD" stop-opacity="0.025"/>
      <stop offset="100%%" stop-color="#C6FF34" stop-opacity="0.04"/>
    </linearGradient>
    <linearGradient id="go_rim" x1="0%%" y1="0%%" x2="100%%" y2="100%%">
      <stop offset="0%%" stop-color="#FFFFFF" stop-opacity="0.60"/>
      <stop offset="34%%" stop-color="#9D6BFF" stop-opacity="0.54"/>
      <stop offset="68%%" stop-color="#34D399" stop-opacity="0.44"/>
      <stop offset="100%%" stop-color="#C6FF34" stop-opacity="0.38"/>
    </linearGradient>
    <linearGradient id="go_glint" x1="0%%" y1="0%%" x2="100%%" y2="0%%">
      <stop offset="0%%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="22%%" stop-color="#FFFFFF" stop-opacity="0.68"/>
      <stop offset="58%%" stop-color="#C4B5FD" stop-opacity="0.38"/>
      <stop offset="100%%" stop-color="#C6FF34" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="go_shimmer" x1="0%%" y1="0%%" x2="100%%" y2="0%%">
      <stop offset="0%%" stop-color="#F4F2EA" stop-opacity="0"/>
      <stop offset="50%%" stop-color="#FFFFFF" stop-opacity="0.72"/>
      <stop offset="100%%" stop-color="#F4F2EA" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="go_clip"><rect x="0" y="0" width="1200" height="184" rx="14"/></clipPath>
    <clipPath id="go_p1"><rect x="20" y="46" width="414" height="124" rx="12"/></clipPath>
    <clipPath id="go_p2"><rect x="448" y="46" width="732" height="124" rx="12"/></clipPath>
    <clipPath id="go_b1"><rect x="472" y="79" width="%d" height="6" rx="3"/></clipPath>
    <clipPath id="go_b2"><rect x="472" y="118" width="%d" height="6" rx="3"/></clipPath>
    <clipPath id="go_b3"><rect x="472" y="157" width="%d" height="6" rx="3"/></clipPath>
    <style>
      .t-title { font-family: 'Cinzel', Georgia, serif; font-weight: 600; }
      .t-num { font-family: 'Cinzel', Georgia, serif; font-weight: 800; font-variant-numeric: tabular-nums; }
      .t-body { font-family: 'Cormorant Garamond', Georgia, serif; font-weight: 600; }
      .t-it { font-family: 'Cormorant Garamond', Georgia, serif; font-style: italic; font-weight: 500; }
      .t-mono { font-family: ui-monospace, 'JetBrains Mono', monospace; font-weight: 600; font-variant-numeric: tabular-nums; }
      @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
    </style>
  </defs>

  <g clip-path="url(#go_clip)">
    <rect x="0" y="0" width="1200" height="184" fill="url(#go_bg)"/>
    <g filter="url(#go_blur)">
      <ellipse cx="180" cy="64" rx="160" ry="60" fill="#7F3AED" fill-opacity="0.44"/>
      <ellipse cx="590" cy="140" rx="180" ry="56" fill="#22C55E" fill-opacity="0.22"/>
      <ellipse cx="990" cy="64" rx="170" ry="60" fill="#A855F7" fill-opacity="0.30"/>
    </g>
    <rect x="0" y="0" width="1200" height="184" fill="url(#go_orb1)"/>
    <rect x="0" y="0" width="1200" height="184" fill="url(#go_orb2)"/>
    <!-- Subtle Atmospheric Übel-Tinted Horizon Silhouette Behind Frosted Panes -->
    <path d="M 0 184 L 0 132 Q 160 88 330 122 T 680 104 T 1020 126 L 1200 96 L 1200 184 Z" fill="#1F123A" fill-opacity="0.46"><animate attributeName="fill-opacity" values="0.34;0.58;0.34" dur="7.5s" repeatCount="indefinite"/></path>
    <path d="M 0 184 L 0 152 Q 220 116 470 144 T 910 128 L 1200 142 L 1200 184 Z" fill="#0B091A" fill-opacity="0.62"/>
    <circle cx="248" cy="176" r="1.7" fill="#34D399" opacity="0"><animate attributeName="cy" values="176;22" dur="6.8s" begin="1.2s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.82;0" dur="6.8s" begin="1.2s" repeatCount="indefinite"/></circle>
    <circle cx="441" cy="172" r="1.6" fill="#C6FF34" opacity="0"><animate attributeName="cy" values="172;24" dur="6.4s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.86;0" dur="6.4s" repeatCount="indefinite"/></circle>
    <circle cx="812" cy="174" r="1.5" fill="#C4B5FD" opacity="0"><animate attributeName="cy" values="174;26" dur="7.2s" begin="2.5s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.84;0" dur="7.2s" begin="2.5s" repeatCount="indefinite"/></circle>
    <circle cx="1092" cy="176" r="1.6" fill="#C6FF34" opacity="0"><animate attributeName="cy" values="176;20" dur="6.6s" begin="0.5s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.78;0" dur="6.6s" begin="0.5s" repeatCount="indefinite"/></circle>
    <polygon points="0,0 260,0 144,184 0,184" fill="#7F3AED" fill-opacity="0.09"/>
    <polygon points="940,0 1200,0 1200,184 1044,184" fill="#34D399" fill-opacity="0.055"/>
    <rect x="0" y="0" width="1200" height="184" fill="url(#go_frost)"/>
    <line x1="18" y1="1.1" x2="760" y2="1.1" stroke="url(#go_glint)" stroke-width="1.4"/>

    <!-- Editorial Header Bar -->
    <text x="28" y="31" class="t-title" font-size="15.5" fill="#F4F2EA">Global Dungeon Ledger</text>
    <text x="234" y="31" class="t-it" font-size="14" fill="#C4B5FD">Go Serverless runtime</text>
    <rect x="1008" y="14" width="168" height="22" rx="11" fill="url(#go_pane_glass)" stroke="#C4B5FD" stroke-opacity="0.32" stroke-width="0.9"/>
    <text x="1092" y="29" text-anchor="middle" class="t-mono" font-size="10.8" fill="%s">%s</text>

    <!-- Floating Frosted Glass Pane I (Left 35%% Victory Anchor) -->
    <rect x="20" y="48" width="414" height="124" rx="12" fill="#020108" fill-opacity="0.46"/>
    <g clip-path="url(#go_p1)">
      <rect x="20" y="46" width="414" height="124" fill="url(#go_pane_glass)"/>
      <g transform="skewX(-22)"><rect x="-140" y="40" width="110" height="140" fill="url(#go_shimmer)" opacity="0.24"><animate attributeName="x" values="-140;540;540" keyTimes="0;0.38;1" keySplines="0.4 0 0.2 1;0 0 1 1" calcMode="spline" dur="7.6s" repeatCount="indefinite"/></rect></g>
    </g>
    <rect x="20" y="46" width="414" height="124" rx="12" fill="none" stroke="url(#go_rim)" stroke-width="1.05"/>
    <line x1="34" y1="46.8" x2="310" y2="46.8" stroke="#FFFFFF" stroke-opacity="0.52" stroke-width="1.2"/>
    <rect x="32" y="46" width="54" height="1.5" rx="0.7" fill="#C6FF34" opacity="0.82"><animate attributeName="x" values="32;366;32" dur="5.8s" repeatCount="indefinite"/></rect>
    <circle cx="42" cy="65.5" r="3" fill="#C6FF34"><animate attributeName="opacity" values="0.4;1;0.4" dur="1.6s" repeatCount="indefinite"/></circle>
    <circle cx="42" cy="65.5" r="3" fill="none" stroke="#C6FF34" stroke-width="0.9"><animate attributeName="r" values="3;9;3" dur="2.0s" repeatCount="indefinite"/><animate attributeName="stroke-opacity" values="0.75;0;0.75" dur="2.0s" repeatCount="indefinite"/></circle>
    <text x="52" y="70" class="t-body" font-size="13.5" fill="#C6FF34">Chambers cleared across all visitors</text>
    <text x="36" y="114" class="t-num" font-size="42" fill="#F4F2EA">%d</text>
    <text x="132" y="103" class="t-it" font-size="15.5" fill="#EAD292">%s</text>
    <text x="132" y="120" class="t-body" font-size="13" fill="#D5CFE6">Relic: %s</text>

    <rect x="34" y="133" width="386" height="26" rx="7" fill="#0B0918" fill-opacity="0.62" stroke="#9D6BFF" stroke-opacity="0.34" stroke-width="0.8"/>
    <text x="46" y="150" class="t-mono" font-size="11.2" fill="#D5CFE6">%d turns cast</text>
    <text x="408" y="150" text-anchor="end" class="t-mono" font-size="11.2" fill="#C6FF34">%d Frieren rescues</text>

    <!-- Floating Frosted Glass Pane II (Right 61%% Comparative Ledger) -->
    <rect x="448" y="48" width="732" height="124" rx="12" fill="#020108" fill-opacity="0.46"/>
    <g clip-path="url(#go_p2)">
      <rect x="448" y="46" width="732" height="124" fill="url(#go_pane_glass)"/>
      <g transform="skewX(-22)"><rect x="290" y="40" width="140" height="140" fill="url(#go_shimmer)" opacity="0.22"><animate attributeName="x" values="290;1290;1290" keyTimes="0;0.38;1" keySplines="0.4 0 0.2 1;0 0 1 1" calcMode="spline" dur="8.8s" begin="1.8s" repeatCount="indefinite"/></rect></g>
    </g>
    <rect x="448" y="46" width="732" height="124" rx="12" fill="none" stroke="url(#go_rim)" stroke-width="1.05"/>
    <line x1="464" y1="46.8" x2="920" y2="46.8" stroke="#FFFFFF" stroke-opacity="0.52" stroke-width="1.2"/>
    <rect x="462" y="46" width="82" height="1.5" rx="0.7" fill="#C4B5FD" opacity="0.80"><animate attributeName="x" values="462;1086;462" dur="6.8s" begin="0.9s" repeatCount="indefinite"/></rect>
    <text x="472" y="71" class="t-body" font-size="14" fill="#F4F2EA">Authentic grimoire discoveries</text>
    <text x="1156" y="71" text-anchor="end" class="t-mono" font-size="12" fill="#C6FF34">%.1f%% (%d found)</text>
    <rect x="472" y="79" width="684" height="6" rx="3" fill="#120E24" fill-opacity="0.85"/>
    <rect x="472" y="79" width="%d" height="6" rx="3" fill="#C6FF34"/>
    <g clip-path="url(#go_b1)"><rect x="380" y="78" width="96" height="8" fill="url(#go_shimmer)"><animate attributeName="x" values="380;1180;1180" keyTimes="0;0.55;1" dur="4.2s" repeatCount="indefinite"/></rect></g>

    <text x="472" y="110" class="t-body" font-size="14" fill="#F4F2EA">Mimic trap encounters <tspan class="t-it" font-size="13" fill="#C4B5FD">(Frieren claims 99%% safe)</tspan></text>
    <text x="1156" y="110" text-anchor="end" class="t-mono" font-size="12" fill="#C4B5FD">%.1f%% (%d traps)</text>
    <rect x="472" y="118" width="684" height="6" rx="3" fill="#120E24" fill-opacity="0.85"/>
    <rect x="472" y="118" width="%d" height="6" rx="3" fill="#7F3AED"/>
    <g clip-path="url(#go_b2)"><rect x="380" y="117" width="96" height="8" fill="url(#go_shimmer)"><animate attributeName="x" values="380;1180;1180" keyTimes="0;0.55;1" dur="4.6s" begin="1.1s" repeatCount="indefinite"/></rect></g>

    <text x="472" y="149" class="t-body" font-size="14" fill="#F4F2EA">Spiegel boss integrity <tspan class="t-it" font-size="13" fill="#D5CFE6">— %s</tspan></text>
    <text x="1156" y="149" text-anchor="end" class="t-mono" font-size="12" fill="#34D399">%d / %d HP</text>
    <rect x="472" y="157" width="684" height="6" rx="3" fill="#120E24" fill-opacity="0.85"/>
    <rect x="472" y="157" width="%d" height="6" rx="3" fill="#34D399"/>
    <g clip-path="url(#go_b3)"><rect x="380" y="156" width="96" height="8" fill="url(#go_shimmer)"><animate attributeName="x" values="380;1180;1180" keyTimes="0;0.55;1" dur="4.4s" begin="2.2s" repeatCount="indefinite"/></rect></g>
  </g>
  <rect x="0.6" y="0.6" width="1198.8" height="182.8" rx="13.4" fill="none" stroke="url(#go_rim)" stroke-width="1.2"/>
</svg>`,
		grimBarW, mimicBarW, bossBarW,
		storageCol, storageBadge,
		s.Wins, chamberEsc, relicEsc,
		s.Turn, s.RescuesCount,
		rep.GrimoireRate, s.GrimoiresFound, grimBarW,
		rep.MimicRate, s.MimicsTriggered, mimicBarW,
		statusEsc, s.BossHP, s.BossMaxHP, bossBarW,
	)
}

func truncate(s string, maxLen int) string {
	runes := []rune(s)
	if len(runes) <= maxLen {
		return s
	}
	return string(runes[:maxLen-1]) + "…"
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}

func Handler(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2500*time.Millisecond)
	defer cancel()

	url, token := resolveUpstashEnv()
	client := &http.Client{Timeout: 2500 * time.Millisecond}
	snap, storage := FetchSnapshot(ctx, client, url, token)
	rep := BuildReport(snap, storage)

	w.Header().Set("Cache-Control", "no-cache, no-store, must-revalidate, max-age=0, s-maxage=0")
	w.Header().Set("CDN-Cache-Control", "no-store")
	w.Header().Set("Vercel-CDN-Cache-Control", "no-store")

	if r.URL.Query().Get("format") == "json" {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_ = json.NewEncoder(w).Encode(rep)
		return
	}

	w.Header().Set("Content-Type", "image/svg+xml; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = io.WriteString(w, RenderSVG(rep))
}
