package main

import (
	"encoding/binary"
	"encoding/json"
	"fmt"
	"log"
	"math"
	"math/rand"
	"net/http"
	"os"
	"sort"
	"strconv"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

const (
	ArenaRadius = 4480.0
	WorldSize   = ArenaRadius * 2.0
	CellSize    = 32.0
	GridDim     = int(WorldSize / CellSize)
	MinSegments = 6
	MaxSegments = 44
	BotCount    = 12
	MaxOrbs     = 350
	OrbValScale = 900.0 / 350.0
	MaxVeins    = 270
	MaxBullets  = 320
	MaxStatLvl  = 7
	MaxPlayers  = 35
	MaxTeamSize = 5
	EnemyColor  = "#e64a4a"
	PlayerColor = "#24a8e6"
	PhysicsHz   = 28
	BroadcastHz = 15
	CullMargin  = 250.0
)


var TeamColors = []string{
	"",          // 0 = no team
	"#42d674",   // 1
	"#b46bff",   // 2
	"#ff9a2e",   // 3
	"#2ee6d6",   // 4
	"#ff5eb8",   // 5
	"#f2d638",   // 6
	"#a2e635",   // 7
	"#ff7675",   // 8
}

type Team struct {
	ID        int
	ColorID   uint8
	Color     string
	Members   []*Client
	CreatedAt time.Time
}

var BotNames = []string{
	"MoleKing", "ViperTank", "BurrowX", "SlateBite", "GoldRush",
	"CoreHunter", "DiggyPro", "IronWorm", "PrismFang", "TunnelRat",
	"GeoBorer", "Quartz", "SubTerra", "MegaMole", "Bedrocker",
}

var StatKeys = []string{"drill", "speed", "hp", "damage", "reload", "bulletSpeed"}

type ClassDef struct {
	ID                string   `json:"id"`
	Name              string   `json:"name"`
	Tier              int      `json:"tier"`
	Zoom              float64  `json:"zoom"`
	DrillType         string   `json:"drillType"`
	DrillWidthMult    float64  `json:"drillWidthMult"`
	IgnoreTerrainSlow bool     `json:"ignoreTerrainSlow"`
	TurretInterval    int      `json:"turretInterval"`
	HeadWeapon        string   `json:"headWeapon"`
	SegmentWeapon     string   `json:"segmentWeapon"`
	DamageMult        float64  `json:"damageMult"`
	ReloadMult        float64  `json:"reloadMult"`
	BulletSpeedMult   float64  `json:"bulletSpeedMult"`
	RangeMult         float64  `json:"rangeMult"`
	BulletRadius      float64  `json:"bulletRadius"`
	BulletPierce      int      `json:"bulletPierce"`
	DrillDamageMult   float64  `json:"drillDamageMult"`
	ArmorMult         float64  `json:"armorMult"`
	Spread            float64  `json:"spread"`
	EvolvesTo         []string `json:"evolvesTo"`
}

var Classes = map[string]ClassDef{
	"digger":          {ID: "digger", Name: "Digger", Tier: 0, Zoom: 1.0, DrillType: "single", DrillWidthMult: 1.15, IgnoreTerrainSlow: false, TurretInterval: 4, HeadWeapon: "cannon", SegmentWeapon: "turret", DamageMult: 1, ReloadMult: 1, BulletSpeedMult: 1, RangeMult: 1, BulletRadius: 6, BulletPierce: 1, DrillDamageMult: 1, ArmorMult: 1, Spread: 0, EvolvesTo: []string{"twin_drill", "sniper_worm", "machine_worm"}},
	"twin_drill":      {ID: "twin_drill", Name: "Twin-Drill", Tier: 1, Zoom: 0.92, DrillType: "twin", DrillWidthMult: 1.84, IgnoreTerrainSlow: false, TurretInterval: 3, HeadWeapon: "twin", SegmentWeapon: "turret", DamageMult: 0.92, ReloadMult: 0.88, BulletSpeedMult: 1.05, RangeMult: 1.05, BulletRadius: 6.5, BulletPierce: 1, DrillDamageMult: 1.45, ArmorMult: 0.92, Spread: 0, EvolvesTo: []string{"mega_borer"}},
	"sniper_worm":     {ID: "sniper_worm", Name: "Sniper-Worm", Tier: 1, Zoom: 0.77, DrillType: "pointed", DrillWidthMult: 1.12, IgnoreTerrainSlow: false, TurretInterval: 3, HeadWeapon: "sniper", SegmentWeapon: "sniper_turret", DamageMult: 1.55, ReloadMult: 1.35, BulletSpeedMult: 1.42, RangeMult: 1.55, BulletRadius: 6.2, BulletPierce: 1, DrillDamageMult: 1.1, ArmorMult: 1, Spread: 0, EvolvesTo: []string{"rail_serpent"}},
	"machine_worm":    {ID: "machine_worm", Name: "Machine-Worm", Tier: 1, Zoom: 0.91, DrillType: "broad", DrillWidthMult: 1.2, IgnoreTerrainSlow: false, TurretInterval: 3, HeadWeapon: "machine", SegmentWeapon: "machine_turret", DamageMult: 0.72, ReloadMult: 0.48, BulletSpeedMult: 1.14, RangeMult: 1.02, BulletRadius: 5.2, BulletPierce: 1, DrillDamageMult: 1.1, ArmorMult: 1, Spread: 0.12, EvolvesTo: []string{"gatling_serpent"}},
	"mega_borer":      {ID: "mega_borer", Name: "Mega-Borer", Tier: 2, Zoom: 0.84, DrillType: "triple", DrillWidthMult: 2.3, IgnoreTerrainSlow: true, TurretInterval: 3, HeadWeapon: "heavy_twin", SegmentWeapon: "heavy_turret", DamageMult: 1.45, ReloadMult: 0.95, BulletSpeedMult: 1.15, RangeMult: 1.18, BulletRadius: 9.5, BulletPierce: 1, DrillDamageMult: 2.1, ArmorMult: 0.82, Spread: 0, EvolvesTo: []string{}},
	"rail_serpent":    {ID: "rail_serpent", Name: "Rail-Serpent", Tier: 2, Zoom: 0.65, DrillType: "rail", DrillWidthMult: 1.25, IgnoreTerrainSlow: false, TurretInterval: 3, HeadWeapon: "rail", SegmentWeapon: "rail_turret", DamageMult: 2.05, ReloadMult: 1.48, BulletSpeedMult: 2.05, RangeMult: 1.9, BulletRadius: 6.8, BulletPierce: 4, DrillDamageMult: 1.25, ArmorMult: 0.95, Spread: 0, EvolvesTo: []string{}},
	"gatling_serpent": {ID: "gatling_serpent", Name: "Gatling-Serpent", Tier: 2, Zoom: 0.82, DrillType: "triple_narrow", DrillWidthMult: 1.42, IgnoreTerrainSlow: false, TurretInterval: 3, HeadWeapon: "gatling", SegmentWeapon: "gatling_turret", DamageMult: 0.78, ReloadMult: 0.34, BulletSpeedMult: 1.24, RangeMult: 1.15, BulletRadius: 5.5, BulletPierce: 1, DrillDamageMult: 1.32, ArmorMult: 0.88, Spread: 0.16, EvolvesTo: []string{}},
}

type VeinDef struct {
	HP    float64
	XP    float64
	Mass  float64
	R     float64
	Color string
	Glow  string
	Sides int
}

var VeinTypes = map[string]VeinDef{
	"amber":    {HP: 20, XP: 28, Mass: 22, R: 14, Color: "#f59f2a", Glow: "#ffd080", Sides: 4},
	"crystal":  {HP: 58, XP: 78, Mass: 58, R: 21, Color: "#39dcf2", Glow: "#9cf5ff", Sides: 6},
	"amethyst": {HP: 115, XP: 155, Mass: 110, R: 27, Color: "#c45af5", Glow: "#eba8ff", Sides: 5},
	"gold":     {HP: 185, XP: 270, Mass: 190, R: 34, Color: "#ffd13b", Glow: "#fff099", Sides: 7},
	"royal":    {HP: 420, XP: 620, Mass: 420, R: 46, Color: "#ffba1a", Glow: "#ffe980", Sides: 8},
}

func clamp(v, a, b float64) float64 {
	if v < a {
		return a
	}
	if v > b {
		return b
	}
	return v
}

func clampInt(v, a, b int) int {
	if v < a {
		return a
	}
	if v > b {
		return b
	}
	return v
}

func lerp(a, b, t float64) float64 { return a + (b-a)*t }

func distSq(x1, y1, x2, y2 float64) float64 {
	dx, dy := x2-x1, y2-y1
	return dx*dx + dy*dy
}

func dist(x1, y1, x2, y2 float64) float64 { return math.Hypot(x2-x1, y2-y1) }

func randRange(a, b float64) float64 { return a + rand.Float64()*(b-a) }

func randInt(a, b int) int { return a + rand.Intn(b-a+1) }

func angleDiff(a, b float64) float64 {
	d := b - a
	for d > math.Pi {
		d -= math.Pi * 2
	}
	for d < -math.Pi {
		d += math.Pi * 2
	}
	return d
}

func lerpAngle(a, b, t float64) float64 { return a + angleDiff(a, b)*t }

func xpForNextLevel(l int) float64 {
	return math.Round(45 + float64(l)*28 + math.Pow(float64(l), 1.55)*14)
}

func shadeHex(hex string, pct int) string {
	if len(hex) < 7 || hex[0] != '#' {
		return hex
	}
	n, err := strconv.ParseUint(hex[1:7], 16, 32)
	if err != nil {
		return hex
	}
	delta := int(math.Round(2.55 * float64(pct)))
	r := clampInt(int((n>>16)&255)+delta, 0, 255)
	g := clampInt(int((n>>8)&255)+delta, 0, 255)
	b := clampInt(int(n&255)+delta, 0, 255)
	return fmt.Sprintf("#%02x%02x%02x", r, g, b)
}

func rainbowColor(t float64, sat, light int) string {
	h := math.Mod(t, 360)
	if h < 0 {
		h += 360
	}
	return fmt.Sprintf("hsl(%.0f,%d%%,%d%%)", h, sat, light)
}

type RegenCell struct {
	Idx   int
	GX    int
	GY    int
	WX    float64
	WY    float64
	Type  uint8
	Timer float64
	Fill  float64
}

type CarveItem struct {
	X int `json:"x"`
	Y int `json:"y"`
	R int `json:"r"`
}

type CarveResult struct {
	Count    int
	MaxType  uint8
	Hardness float64
	TypeCnt  [7]int
}

type Terrain struct {
	Grid       []uint8
	BaseGrid   []uint8
	RegenState map[int]*RegenCell
	CarveBatch []CarveItem
}

func NewTerrain() *Terrain {
	t := &Terrain{
		Grid:       make([]uint8, GridDim*GridDim),
		BaseGrid:   make([]uint8, GridDim*GridDim),
		RegenState: make(map[int]*RegenCell),
	}
	t.Gen()
	return t
}

func (t *Terrain) sampleType(wx, wy float64) uint8 {
	r := math.Hypot(wx, wy) / ArenaRadius
	n := (math.Sin(wx*0.0021+math.Cos(wy*0.0018)*1.4)+math.Cos(wy*0.0023-math.Sin(wx*0.0015)*1.2))*0.45 + math.Sin(wx*0.0049+wy*0.0037)*0.22
	if r > 0.72 && n > -0.25 {
		return 3
	}
	if r > 0.40 && n > 0.18 {
		return 2
	}
	if n > 0.55 {
		return 3
	}
	if n > 0.08 {
		return 2
	}
	return 1
}

func (t *Terrain) Gen() {
	clear(t.RegenState)
	t.CarveBatch = t.CarveBatch[:0]
	outer2 := (ArenaRadius + 40) * (ArenaRadius + 40)
	for gy := 0; gy < GridDim; gy++ {
		wy := (float64(gy)+0.5)*CellSize - ArenaRadius
		for gx := 0; gx < GridDim; gx++ {
			wx := (float64(gx)+0.5)*CellSize - ArenaRadius
			if wx*wx+wy*wy > outer2 {
				t.Grid[gy*GridDim+gx] = 3
			} else {
				t.Grid[gy*GridDim+gx] = t.sampleType(wx, wy)
			}
		}
	}
	t.carveGrid(0, 0, 260)
	for i := 0; i < 20; i++ {
		a := (float64(i)/20.0)*math.Pi*2 + randRange(-0.18, 0.18)
		r := randRange(580, ArenaRadius-420)
		cx, cy := math.Cos(a)*r, math.Sin(a)*r
		t.carveGrid(cx, cy, randRange(95, 160))
		if i%2 == 0 {
			a2 := a + randRange(0.4, 1.3)
			l := randRange(200, 360)
			for s := 1; s <= 9; s++ {
				t.carveGrid(cx+math.Cos(a2)*l*(float64(s)/9.0), cy+math.Sin(a2)*l*(float64(s)/9.0), randRange(44, 62))
			}
		}
	}
	// Spawn rare pockets: 4 = gold sand, 5 = peat/coal, 6 = oil/bitumen
	spawnPocket := func(typ uint8, count int, minR, maxR float64) {
		for p := 0; p < count; p++ {
			a := rand.Float64() * math.Pi * 2
			r := randRange(420, ArenaRadius-280)
			cx, cy := math.Cos(a)*r, math.Sin(a)*r
			pr := randRange(minR, maxR)
			minX := clampInt(int(math.Floor((cx-pr+ArenaRadius)/CellSize)), 0, GridDim-1)
			maxX := clampInt(int(math.Floor((cx+pr+ArenaRadius)/CellSize)), 0, GridDim-1)
			minY := clampInt(int(math.Floor((cy-pr+ArenaRadius)/CellSize)), 0, GridDim-1)
			maxY := clampInt(int(math.Floor((cy+pr+ArenaRadius)/CellSize)), 0, GridDim-1)
			pr2 := pr * pr
			for gy := minY; gy <= maxY; gy++ {
				dy := (float64(gy)+0.5)*CellSize - ArenaRadius - cy
				for gx := minX; gx <= maxX; gx++ {
					dx := (float64(gx)+0.5)*CellSize - ArenaRadius - cx
					if dx*dx+dy*dy <= pr2*randRange(0.7, 1.15) {
						idx := gy*GridDim + gx
						if t.Grid[idx] > 0 {
							t.Grid[idx] = typ
						}
					}
				}
			}
		}
	}
	spawnPocket(4, 24, 34, 64)
	spawnPocket(5, 38, 42, 78)
	spawnPocket(6, 20, 32, 58)
	copy(t.BaseGrid, t.Grid)
}

func (t *Terrain) carveGrid(wx, wy, rad float64) {
	minX := clampInt(int(math.Floor((wx-rad+ArenaRadius)/CellSize)), 0, GridDim-1)
	maxX := clampInt(int(math.Floor((wx+rad+ArenaRadius)/CellSize)), 0, GridDim-1)
	minY := clampInt(int(math.Floor((wy-rad+ArenaRadius)/CellSize)), 0, GridDim-1)
	maxY := clampInt(int(math.Floor((wy+rad+ArenaRadius)/CellSize)), 0, GridDim-1)
	r2 := rad * rad
	for gy := minY; gy <= maxY; gy++ {
		dy := (float64(gy)+0.5)*CellSize - ArenaRadius - wy
		for gx := minX; gx <= maxX; gx++ {
			dx := (float64(gx)+0.5)*CellSize - ArenaRadius - wx
			if dx*dx+dy*dy <= r2 {
				t.Grid[gy*GridDim+gx] = 0
			}
		}
	}
}

func (t *Terrain) GetCell(wx, wy float64) uint8 {
	gx := int(math.Floor((wx + ArenaRadius) / CellSize))
	gy := int(math.Floor((wy + ArenaRadius) / CellSize))
	if gx < 0 || gx >= GridDim || gy < 0 || gy >= GridDim {
		return 3
	}
	return t.Grid[gy*GridDim+gx]
}

func cellHardness(c uint8) float64 {
	switch c {
	case 1:
		return 1.0
	case 2:
		return 3.0
	case 3:
		return 6.6
	case 4:
		return 0.6
	case 5:
		return 1.8
	case 6:
		return 1.4
	default:
		return 0
	}
}

func (t *Terrain) SampleHardness(wx, wy, rad float64) float64 {
	pts := [5][2]float64{{wx, wy}, {wx + rad*0.55, wy}, {wx - rad*0.55, wy}, {wx, wy + rad*0.55}, {wx, wy - rad*0.55}}
	s := 0.0
	for _, p := range pts {
		s += cellHardness(t.GetCell(p[0], p[1]))
	}
	return s / 5.0
}

func (t *Terrain) Carve(wx, wy, rad float64) CarveResult {
	minX := clampInt(int(math.Floor((wx-rad+ArenaRadius)/CellSize)), 0, GridDim-1)
	maxX := clampInt(int(math.Floor((wx+rad+ArenaRadius)/CellSize)), 0, GridDim-1)
	minY := clampInt(int(math.Floor((wy-rad+ArenaRadius)/CellSize)), 0, GridDim-1)
	maxY := clampInt(int(math.Floor((wy+rad+ArenaRadius)/CellSize)), 0, GridDim-1)
	r2 := rad * rad
	count := 0
	var maxType uint8
	var typeCnt [7]int
	hSum := 0.0
	for gy := minY; gy <= maxY; gy++ {
		cy := (float64(gy)+0.5)*CellSize - ArenaRadius
		dy := cy - wy
		for gx := minX; gx <= maxX; gx++ {
			cx := (float64(gx)+0.5)*CellSize - ArenaRadius
			dx := cx - wx
			if dx*dx+dy*dy <= r2 {
				idx := gy*GridDim + gx
				cell := t.Grid[idx]
				if cell != 0 {
					t.Grid[idx] = 0
					count++
					if cell < 7 {
						typeCnt[cell]++
					}
					if cell > maxType {
						maxType = cell
					}
					hSum += cellHardness(cell)
					if t.BaseGrid[idx] > 0 {
						t.RegenState[idx] = &RegenCell{
							Idx: idx, GX: gx, GY: gy, WX: cx, WY: cy,
							Type: t.BaseGrid[idx], Timer: 4.0, Fill: 0,
						}
					}
				} else if reg, ok := t.RegenState[idx]; ok {
					if reg.Fill > 0 {
						reg.Fill = 0
					}
					reg.Timer = 4.0
				}
			}
		}
	}
	if count > 0 {
		t.CarveBatch = append(t.CarveBatch, CarveItem{
			X: int(math.Round(wx)),
			Y: int(math.Round(wy)),
			R: int(math.Round(rad)),
		})
	}
	hardness := 0.0
	if count > 0 {
		hardness = hSum / float64(count)
	}
	return CarveResult{Count: count, MaxType: maxType, Hardness: hardness, TypeCnt: typeCnt}
}

func (t *Terrain) UpdateRegen(dt float64, creatures []*Creature) {
	if len(t.RegenState) == 0 {
		return
	}
	var done []int
	for idx, reg := range t.RegenState {
		if reg.Timer > 0 {
			reg.Timer -= dt
			continue
		}
		if reg.Fill == 0 && isCellOccupied(reg.WX, reg.WY, creatures) {
			reg.Timer = 2.0
			continue
		}
		reg.Fill = math.Min(1, reg.Fill+dt*0.67)
		if reg.Fill >= 1 {
			t.Grid[reg.Idx] = reg.Type
			done = append(done, idx)
		}
	}
	for _, idx := range done {
		delete(t.RegenState, idx)
	}
}

func isCellOccupied(wx, wy float64, creatures []*Creature) bool {
	const m = 34.0
	for _, c := range creatures {
		if c.Dead {
			continue
		}
		if wx+m < c.MinX || wx-m > c.MaxX || wy+m < c.MinY || wy-m > c.MaxY {
			continue
		}
		for _, sg := range c.Segments {
			r := sg.R + m
			if distSq(wx, wy, sg.X, sg.Y) < r*r {
				return true
			}
		}
	}
	return false
}

type Segment struct {
	X           float64
	Y           float64
	R           float64
	Angle       float64
	TurretAngle   float64
	Reload        float64
	Recoil        float64
	Alt         int
	HP          float64
	MaxHP       float64
	LastDmg     float64
	Flash       float64
	TargetX     float64
	TargetY     float64
	HasTarget   bool
	ScanTimer   float64
}

type StatsMap struct {
	Drill       int `json:"drill"`
	Speed       int `json:"speed"`
	HP          int `json:"hp"`
	Damage      int `json:"damage"`
	Reload      int `json:"reload"`
	BulletSpeed int `json:"bulletSpeed"`
}

func (s *StatsMap) Get(key string) int {
	switch key {
	case "drill":
		return s.Drill
	case "speed":
		return s.Speed
	case "hp":
		return s.HP
	case "damage":
		return s.Damage
	case "reload":
		return s.Reload
	case "bulletSpeed":
		return s.BulletSpeed
	}
	return MaxStatLvl
}

func (s *StatsMap) Inc(key string) bool {
	switch key {
	case "drill":
		if s.Drill >= MaxStatLvl {
			return false
		}
		s.Drill++
		return true
	case "speed":
		if s.Speed >= MaxStatLvl {
			return false
		}
		s.Speed++
		return true
	case "hp":
		if s.HP >= MaxStatLvl {
			return false
		}
		s.HP++
		return true
	case "damage":
		if s.Damage >= MaxStatLvl {
			return false
		}
		s.Damage++
		return true
	case "reload":
		if s.Reload >= MaxStatLvl {
			return false
		}
		s.Reload++
		return true
	case "bulletSpeed":
		if s.BulletSpeed >= MaxStatLvl {
			return false
		}
		s.BulletSpeed++
		return true
	}
	return false
}

type PlayerInput struct {
	WX         float64
	WY         float64
	LMB        bool
	Space      bool
	AutoFire   bool
	MoveActive bool
	MoveAngle  float64
}

type Creature struct {
	ID          int
	Name        string
	NameBytes   []byte
	SpawnTime   float64
	IsBot       bool
	Client      *Client
	TeamID      int
	TeamColorID uint8
	Color       string
	Outline     string
	Highlight   string
	ClassID     string
	X           float64
	Y           float64
	Angle       float64
	TargetAngle float64
	DrillPhase    float64
	DrillSpin     float64
	DrillHeat     float64
	SmolderTimer  float64
	OilSlowTimer  float64
	OilBoostTimer float64
	Level       int
	XP          float64
	XPNeeded    float64
	Mass        float64
	PeakMass    float64
	SkillPoints int
	Stats       StatsMap
	HP          float64
	MaxHP       float64
	LastDmg     float64
	Invuln      float64
	Flash       float64
	Boosting    bool
	BoostAccum  float64
	HeadR       float64
	TurretAngle float64
	HeadTargetX   float64
	HeadTargetY   float64
	HeadHasTarget bool
	HeadScanTimer float64
	Reload      float64
	Recoil      float64
	TwinAlt         int
	GatlingAlt      int
	TripletStage    int
	TripletSubTimer float64
	Segments    []Segment
	Kills       int
	Dug         int
	MinX        float64
	MaxX        float64
	MinY        float64
	MaxY        float64
	AIBranch    string
	AITimer     float64
	AITx        float64
	AITy        float64
	AIBoost     bool
	Dead        bool
	Input       PlayerInput
}

type OreVein struct {
	ID           int
	Type         string
	Def          VeinDef
	X            float64
	Y            float64
	R            float64
	HP           float64
	MaxHP        float64
	HasAura      bool
	IsRainbow    bool
	XPMult       float64
	Angle        float64
	Spin         float64
	Flash        float64
	PO           float64
	RainbowPhase float64
}

type Orb struct {
	X       float64
	Y       float64
	VX      float64
	VY      float64
	Value   float64
	XP      float64
	Color   string
	R       float64
	Pulse   float64
	Life    float64
	NoOwner int
	NoTimer float64
}

type Bullet struct {
	OwnerID     int
	TeamID      int
	TeamColorID uint8
	X           float64
	Y       float64
	VX      float64
	VY      float64
	Damage  float64
	Radius  float64
	Life    float64
	Pierce  int
	HitIDs  map[int]bool
	Color   string
	Outline string
	IsRail  bool
}

type Client struct {
	Conn         *websocket.Conn
	Send         chan []byte
	Name         string
	CreatureID   int
	TeamID       int
	ViewW        float64
	ViewH        float64
	Closed       bool
	KnownVeins    map[int]uint32
	ActiveVeinIDs map[int]bool
	CarveBuf      []CarveItem
	VisOrbs       []*Orb
	VisBullets    []*Bullet
	VisVeins      []*OreVein
	RemovedVeins  []int
	LastLbSent    float64
	LastLbHash    uint64
	LastPlyCount  int
	mu            sync.Mutex
}

func (c *Client) trySend(data []byte) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.Closed {
		return
	}
	select {
	case c.Send <- data:
	default:
	}
}

func (c *Client) close() {
	c.mu.Lock()
	defer c.mu.Unlock()
	if !c.Closed {
		c.Closed = true
		close(c.Send)
		_ = c.Conn.Close()
	}
}

type GameServer struct {
	mu            sync.Mutex
	terrain       *Terrain
	creatures     []*Creature
	oreVeins      []*OreVein
	orbs          []*Orb
	bullets       []*Bullet
	botRespawns   []float64
	clients       map[*Client]bool
	teams         map[int]*Team
	teamOrder     []int
	nextTeamID    int
	lastTeamsMeta float64
	teamsDirty    bool
	nextID        int
	worldTime     float64
}

func NewGameServer() *GameServer {
	s := &GameServer{
		terrain:    NewTerrain(),
		clients:    make(map[*Client]bool),
		teams:      make(map[int]*Team),
		nextTeamID: 1,
		nextID:     1,
	}
	for i := 0; i < 225; i++ {
		s.spawnVein("")
	}
	for i := 0; i < 8; i++ {
		s.spawnVein("royal")
	}
	shuffled := make([]string, len(BotNames))
	copy(shuffled, BotNames)
	rand.Shuffle(len(shuffled), func(i, j int) { shuffled[i], shuffled[j] = shuffled[j], shuffled[i] })
	for i := 0; i < BotCount; i++ {
		b := s.createCreature("[bot] "+shuffled[i%len(shuffled)], EnemyColor, nil)
		xp := float64(randInt(0, 1100))
		if xp > 0 {
			s.grantXP(b, xp, math.Round(xp*0.42))
		}
	}
	return s
}

func getMaxHp(c *Creature) float64 {
	return math.Round(110 + float64(c.Level-1)*14 + float64(c.Stats.HP)*42 + float64(Classes[c.ClassID].Tier)*45)
}

func getTargetSegs(c *Creature) int {
	return clampInt(MinSegments+1+int(math.Floor(math.Max(0, c.Mass-100)/85))+int(math.Floor(float64(c.Stats.HP)*0.9)), MinSegments, MaxSegments)
}

func getHeadR(c *Creature) float64 {
	return 19.5 + float64(Classes[c.ClassID].Tier)*2.5 + math.Min(float64(c.Level)*0.22, 5.5) + math.Min((c.Mass-100)/1800, 4)
}

func getSegR(c *Creature, i, t int) float64 {
	if i == 0 {
		return c.HeadR
	}
	if i >= t-3 {
		return c.HeadR * (0.44 + float64(t-i)*0.13)
	}
	return c.HeadR * (0.86 + math.Sin(float64(i)*0.55)*0.03)
}

func getSegMaxHp(c *Creature, i, t int) float64 {
	if i < 3 {
		return c.MaxHP
	}
	denom := math.Max(1, float64(t-1-3))
	ratio := clamp(float64(i-3)/denom, 0, 1)
	return math.Max(18, math.Round(c.MaxHP*(0.55-0.35*ratio)))
}

func initSegHp(c *Creature, sg *Segment, i, t int) {
	m := getSegMaxHp(c, i, t)
	sg.MaxHP = m
	sg.HP = m
	sg.LastDmg = -10
	sg.Flash = 0
}

func syncCoreAndSegMaxHp(c *Creature, healDelta float64) {
	t := len(c.Segments)
	for i := range c.Segments {
		sg := &c.Segments[i]
		om := sg.MaxHP
		if om <= 0 {
			om = getSegMaxHp(c, i, t)
		}
		nm := getSegMaxHp(c, i, t)
		sg.MaxHP = nm
		if nm > om {
			sg.HP = math.Min(nm, sg.HP+(nm-om)+healDelta)
		} else {
			sg.HP = math.Min(nm, sg.HP)
		}
	}
}

func getVision(c *Creature) float64 {
	return 560.0 / Classes[c.ClassID].Zoom
}


func (s *GameServer) pickFreeTeamColorID() uint8 {
	used := make(map[uint8]bool)
	for _, t := range s.teams {
		used[t.ColorID] = true
	}
	for id := uint8(1); id < uint8(len(TeamColors)); id++ {
		if !used[id] {
			return id
		}
	}
	return uint8(1 + rand.Intn(len(TeamColors)-1))
}

func (s *GameServer) removeClientFromTeam(cl *Client) {
	if cl == nil || cl.TeamID == 0 {
		return
	}
	t, ok := s.teams[cl.TeamID]
	cl.TeamID = 0
	if !ok {
		return
	}
	next := t.Members[:0]
	for _, m := range t.Members {
		if m != cl {
			next = append(next, m)
		}
	}
	t.Members = next
	if len(t.Members) == 0 {
		delete(s.teams, t.ID)
		order := s.teamOrder[:0]
		for _, id := range s.teamOrder {
			if id != t.ID {
				order = append(order, id)
			}
		}
		s.teamOrder = order
	}
	if cl.CreatureID != 0 {
		if c := s.findCreatureByID(cl.CreatureID); c != nil {
			c.TeamID = 0
			c.TeamColorID = 0
			c.Color = PlayerColor
			c.Outline = shadeHex(PlayerColor, -38)
			c.Highlight = shadeHex(PlayerColor, 28)
		}
	}
	s.teamsDirty = true
}

func (s *GameServer) addClientToTeam(cl *Client, t *Team) bool {
	if cl == nil || t == nil || len(t.Members) >= MaxTeamSize {
		return false
	}
	if cl.TeamID == t.ID {
		return true
	}
	s.removeClientFromTeam(cl)
	t.Members = append(t.Members, cl)
	cl.TeamID = t.ID
	if cl.CreatureID != 0 {
		if c := s.findCreatureByID(cl.CreatureID); c != nil {
			c.TeamID = t.ID
			c.TeamColorID = t.ColorID
			c.Color = t.Color
			c.Outline = shadeHex(t.Color, -38)
			c.Highlight = shadeHex(t.Color, 28)
		}
	}
	s.teamsDirty = true
	return true
}

func (s *GameServer) createTeamForClient(cl *Client) *Team {
	s.removeClientFromTeam(cl)
	cid := s.pickFreeTeamColorID()
	t := &Team{
		ID:        s.nextTeamID,
		ColorID:   cid,
		Color:     TeamColors[cid],
		Members:   []*Client{cl},
		CreatedAt: time.Now(),
	}
	s.nextTeamID++
	s.teams[t.ID] = t
	s.teamOrder = append(s.teamOrder, t.ID)
	cl.TeamID = t.ID
	if cl.CreatureID != 0 {
		if c := s.findCreatureByID(cl.CreatureID); c != nil {
			c.TeamID = t.ID
			c.TeamColorID = t.ColorID
			c.Color = t.Color
			c.Outline = shadeHex(t.Color, -38)
			c.Highlight = shadeHex(t.Color, 28)
		}
	}
	s.teamsDirty = true
	return t
}

func (s *GameServer) joinTeamForClient(cl *Client, teamID int) bool {
	if teamID > 0 {
		if t, ok := s.teams[teamID]; ok {
			return s.addClientToTeam(cl, t)
		}
		return false
	}
	for _, id := range s.teamOrder {
		t := s.teams[id]
		if t != nil && len(t.Members) < MaxTeamSize {
			return s.addClientToTeam(cl, t)
		}
	}
	return false
}

func (s *GameServer) cycleTeamForClient(cl *Client, dir int) bool {
	if len(s.teamOrder) <= 1 || cl.TeamID == 0 {
		return false
	}
	curIdx := -1
	for i, id := range s.teamOrder {
		if id == cl.TeamID {
			curIdx = i
			break
		}
	}
	if curIdx == -1 {
		return false
	}
	if dir >= 0 {
		dir = 1
	} else {
		dir = -1
	}
	n := len(s.teamOrder)
	for step := 1; step < n; step++ {
		idx := (curIdx + dir*step + n*10) % n
		t := s.teams[s.teamOrder[idx]]
		if t != nil && len(t.Members) < MaxTeamSize {
			return s.addClientToTeam(cl, t)
		}
	}
	return false
}

func (s *GameServer) broadcastTeamsMeta() {
	if len(s.clients) == 0 {
		return
	}
	teamCount := len(s.teams)
	for cl := range s.clients {
		payload := map[string]any{
			"type":       "teamsMeta",
			"teamCount":  teamCount,
			"totalSlots": MaxTeamSize,
			"isJoined":   false,
		}
		if cl.TeamID != 0 {
			if t, ok := s.teams[cl.TeamID]; ok {
				members := make([]map[string]any, 0, len(t.Members))
				for _, m := range t.Members {
					entry := map[string]any{
						"name":   m.Name,
						"inGame": false,
						"level":  1,
						"hp":     0,
						"maxHp":  100,
					}
					if m.CreatureID != 0 {
						if c := s.findCreatureByID(m.CreatureID); c != nil && !c.Dead {
							entry["name"] = c.Name
							entry["inGame"] = true
							entry["level"] = c.Level
							entry["hp"] = math.Round(c.HP)
							entry["maxHp"] = math.Round(c.MaxHP)
						}
					}
					members = append(members, entry)
				}
				payload["isJoined"] = true
				payload["teamId"] = t.ID
				payload["color"] = t.Color
				payload["members"] = members
			}
		}
		msg, _ := json.Marshal(payload)
		cl.trySend(msg)
	}
}

func (s *GameServer) findSafeSpawn(minC, minE float64) (float64, float64) {
	for i := 0; i < 35; i++ {
		a := rand.Float64() * math.Pi * 2
		r := randRange(minC, ArenaRadius-420)
		x, y := math.Cos(a)*r, math.Sin(a)*r
		ok := true
		for _, k := range s.creatures {
			if !k.Dead && distSq(x, y, k.X, k.Y) <= minE*minE {
				ok = false
				break
			}
		}
		if ok {
			return x, y
		}
	}
	return randRange(-600, 600), randRange(-600, 600)
}

func (s *GameServer) createCreature(name, color string, cl *Client) *Creature {
	isPlayer := cl != nil
	minC, minE := 380.0, 380.0
	if isPlayer {
		minC, minE = 200, 460
	}
	teamID := 0
	var teamColorID uint8
	if isPlayer && cl.TeamID != 0 {
		if t, ok := s.teams[cl.TeamID]; ok {
			teamID = t.ID
			teamColorID = t.ColorID
			color = t.Color
		}
	}
	x, y := s.findSafeSpawn(minC, minE)
	if teamID > 0 {
		var mates []*Creature
		for _, k := range s.creatures {
			if !k.Dead && k.TeamID == teamID && k.Client != cl {
				mates = append(mates, k)
			}
		}
		if len(mates) > 0 {
			mate := mates[rand.Intn(len(mates))]
			for try := 0; try < 20; try++ {
				a := rand.Float64() * math.Pi * 2
				d := randRange(180, 360)
				tx, ty := mate.X+math.Cos(a)*d, mate.Y+math.Sin(a)*d
				if math.Hypot(tx, ty) > ArenaRadius-220 {
					continue
				}
				safe := true
				for _, k := range s.creatures {
					if !k.Dead && k.TeamID != teamID && distSq(tx, ty, k.X, k.Y) < 280*280 {
						safe = false
						break
					}
				}
				if safe {
					x, y = tx, ty
					break
				}
			}
		}
	}
	ang := rand.Float64() * math.Pi * 2
	branches := []string{"twin_drill", "sniper_worm", "machine_worm"}
	nameB := []byte(name)
	if len(nameB) > 255 {
		nameB = nameB[:255]
	}
	c := &Creature{
		ID: s.nextID, Name: name, NameBytes: nameB, SpawnTime: s.worldTime, IsBot: !isPlayer, Client: cl,
		TeamID: teamID, TeamColorID: teamColorID,
		Color: color, Outline: shadeHex(color, -38), Highlight: shadeHex(color, 28),
		ClassID: "digger", X: x, Y: y, Angle: ang, TargetAngle: ang, DrillSpin: 10,
		Level: 1, XPNeeded: xpForNextLevel(1), Mass: 100, PeakMass: 100,
		LastDmg: -10, Invuln: 2.6, HeadR: 20, TurretAngle: ang, Reload: 0.4,
		MinX: x, MaxX: x, MinY: y, MaxY: y,
		AIBranch: branches[randInt(0, 2)], AITx: x, AITy: y,
	}
	s.nextID++
	c.MaxHP = getMaxHp(c)
	c.HP = c.MaxHP
	c.HeadR = getHeadR(c)
	n := getTargetSegs(c)
	c.Segments = make([]Segment, n)
	for i := 0; i < n; i++ {
		sg := Segment{
			X: c.X - math.Cos(ang)*float64(i)*c.HeadR,
			Y: c.Y - math.Sin(ang)*float64(i)*c.HeadR,
			R: getSegR(c, i, n), Angle: ang, TurretAngle: ang, Reload: randRange(0.2, 0.8),
		}
		initSegHp(c, &sg, i, n)
		c.Segments[i] = sg
	}
	s.terrain.Carve(c.X, c.Y, c.HeadR*2.4)
	s.creatures = append(s.creatures, c)
	return c
}

func (s *GameServer) spawnVein(ft string) {
	if len(s.oreVeins) >= MaxVeins {
		return
	}
	typ := ft
	if typ == "" {
		roll := rand.Float64()
		switch {
		case roll < 0.36:
			typ = "amber"
		case roll < 0.64:
			typ = "crystal"
		case roll < 0.82:
			typ = "amethyst"
		case roll < 0.955:
			typ = "gold"
		default:
			typ = "royal"
		}
	}
	def := VeinTypes[typ]
	var x, y float64
	minR := 180.0
	if typ == "royal" {
		minR = 750
	} else if typ == "gold" {
		minR = 400
	}
	for i := 0; i < 16; i++ {
		a := rand.Float64() * math.Pi * 2
		r := randRange(minR, ArenaRadius-180)
		x, y = math.Cos(a)*r, math.Sin(a)*r
		ok := true
		for _, v := range s.oreVeins {
			minD := def.R + v.R + 60
			if distSq(x, y, v.X, v.Y) <= minD*minD {
				ok = false
				break
			}
		}
		if ok {
			break
		}
	}
	maxHp := def.HP * 5.0
	v := &OreVein{
		ID: s.nextID, Type: typ, Def: def, X: x, Y: y, R: def.R,
		HP: maxHp, MaxHP: maxHp, HasAura: rand.Float64() < 0.005,
		IsRainbow: rand.Float64() < 0.1, XPMult: 10,
		Angle: rand.Float64() * 6.28, Spin: randRange(-0.12, 0.12),
		PO: rand.Float64() * 6.28, RainbowPhase: rand.Float64() * 360,
	}
	s.nextID++
	s.oreVeins = append(s.oreVeins, v)
}

func (s *GameServer) spawnOrb(x, y, val float64, color string, r float64, noOwner int, noTimer float64) {
	if len(s.orbs) >= MaxOrbs {
		s.orbs = s.orbs[1:]
	}
	scaledVal := val * OrbValScale
	a := rand.Float64() * 6.28
	sp := randRange(12, 55)
	if r <= 0 {
		r = clamp(4.2+math.Sqrt(scaledVal)*0.72, 4, 14)
	}
	s.orbs = append(s.orbs, &Orb{
		X: x, Y: y, VX: math.Cos(a) * sp, VY: math.Sin(a) * sp,
		Value: scaledVal, XP: math.Round(scaledVal * 0.92), Color: color,
		R: r, Pulse: rand.Float64() * 6.28, Life: 65, NoOwner: noOwner, NoTimer: noTimer,
	})
}

func (s *GameServer) grantXP(c *Creature, xpAmt, massAmt float64) {
	if c.Dead {
		return
	}
	if massAmt > 0 {
		c.Mass += massAmt
		if c.Mass > c.PeakMass {
			c.PeakMass = c.Mass
		}
	}
	c.XP += xpAmt
	lv := false
	for c.XP >= c.XPNeeded && c.Level < 45 {
		c.XP -= c.XPNeeded
		c.Level++
		c.XPNeeded = xpForNextLevel(c.Level)
		if c.Level <= 36 {
			c.SkillPoints++
		}
		lv = true
	}
	if lv {
		om := c.MaxHP
		c.MaxHP = getMaxHp(c)
		c.HP = math.Min(c.MaxHP, c.HP+(c.MaxHP-om)+18)
		c.HeadR = getHeadR(c)
		syncCoreAndSegMaxHp(c, 18)
	}
}

func (s *GameServer) upgradeStat(c *Creature, key string) bool {
	if c == nil || c.Dead || c.SkillPoints <= 0 {
		return false
	}
	if !c.Stats.Inc(key) {
		return false
	}
	c.SkillPoints--
	if key == "hp" {
		om := c.MaxHP
		c.MaxHP = getMaxHp(c)
		c.HP = math.Min(c.MaxHP, c.HP+(c.MaxHP-om)+25)
		syncCoreAndSegMaxHp(c, 25)
	}
	return true
}

func requiredLevelForTier(tier int) int {
	switch tier {
	case 1:
		return 15
	case 2:
		return 30
	default:
		return 1
	}
}

func getAvailableEvolutions(c *Creature) []string {
	if c == nil || c.Dead {
		return nil
	}
	cur, ok := Classes[c.ClassID]
	if !ok || len(cur.EvolvesTo) == 0 {
		return nil
	}
	var avail []string
	for _, nid := range cur.EvolvesTo {
		nc, exists := Classes[nid]
		if !exists {
			continue
		}
		reqLvl := requiredLevelForTier(nc.Tier)
		if c.Level >= reqLvl {
			avail = append(avail, nid)
		}
	}
	return avail
}

func (s *GameServer) evolve(c *Creature, nid string) {
	if c == nil || c.Dead {
		return
	}
	nc, ok := Classes[nid]
	if !ok {
		return
	}
	allowed := false
	for _, e := range Classes[c.ClassID].EvolvesTo {
		if e == nid {
			allowed = true
			break
		}
	}
	if !allowed {
		return
	}
	reqLvl := requiredLevelForTier(nc.Tier)
	if c.Level < reqLvl {
		return
	}
	c.ClassID = nid
	c.MaxHP = getMaxHp(c)
	c.HP = c.MaxHP
	c.HeadR = getHeadR(c)
	syncCoreAndSegMaxHp(c, c.MaxHP)
	for i := range c.Segments {
		c.Segments[i].HP = c.Segments[i].MaxHP
	}
}

func (s *GameServer) killCreature(v, killer *Creature) {
	if v.Dead {
		return
	}
	v.Dead = true
	drop := math.Max(80, v.Mass*0.72)
	n := clampInt(int(math.Floor(float64(len(v.Segments))*1.4)), 10, 45)
	vp := drop / float64(n)
	for i := 0; i < n; i++ {
		idx := clampInt(int(math.Floor(float64(i)/float64(n)*float64(len(v.Segments)))), 0, len(v.Segments)-1)
		sg := v.Segments[idx]
		col := v.Highlight
		if i%3 == 0 {
			col = "#ffe066"
		}
		s.spawnOrb(sg.X+randRange(-16, 16), sg.Y+randRange(-16, 16), vp, col, clamp(6.5+math.Sqrt(vp)*0.7, 6.5, 14.5), 0, 0)
	}
	if killer != nil && killer.ID != v.ID && !killer.Dead {
		killer.Kills++
		s.grantXP(killer, 60+float64(v.Level)*28, 40)
	}
	if v.Client != nil {
		killerName := "Погиб в глубинах"
		if killer != nil {
			killerName = fmt.Sprintf("%s (%s)", killer.Name, Classes[killer.ClassID].Name)
		}
		msg, _ := json.Marshal(map[string]any{
			"type":       "dead",
			"killerName": killerName,
			"peakMass":   math.Floor(v.PeakMass),
			"level":      v.Level,
			"kills":      v.Kills,
			"duration":   s.worldTime - v.SpawnTime,
		})
		v.Client.trySend(msg)
		v.Client.CreatureID = 0
		s.teamsDirty = true
	} else {
		s.botRespawns = append(s.botRespawns, randRange(2.8, 5))
	}
}

func (s *GameServer) severTail(v *Creature, segIdx int, att *Creature) {
	if v.Dead || segIdx < 3 || segIdx >= len(v.Segments) {
		return
	}
	severed := append([]Segment(nil), v.Segments[segIdx:]...)
	totalBefore := len(v.Segments)
	v.Segments = v.Segments[:segIdx]
	massPerSeg := math.Max(18, (v.Mass-100)/math.Max(1, float64(totalBefore-MinSegments)))
	v.Mass = math.Max(100, v.Mass-float64(len(severed))*massPerSeg*0.92)
	for k, sg := range severed {
		orbVal := clamp(massPerSeg*0.65, 12, 48)
		col := v.Highlight
		if k%2 == 0 {
			col = "#ffe066"
		}
		s.spawnOrb(sg.X+randRange(-12, 12), sg.Y+randRange(-12, 12), orbVal, col, clamp(6+math.Sqrt(orbVal)*0.65, 6, 13), 0, 0)
	}
	if att != nil && !att.Dead && att.ID != v.ID {
		s.grantXP(att, float64(15+len(severed)*14), 0)
	}
	syncCoreAndSegMaxHp(v, 0)
}

func (s *GameServer) applyDmg(v *Creature, amt float64, att *Creature, segIdx int) {
	if v.Dead || v.Invuln > 0 {
		return
	}
	dmg := amt * Classes[v.ClassID].ArmorMult
	idx := clampInt(segIdx, 0, len(v.Segments)-1)
	sg := &v.Segments[idx]
	if idx < 3 {
		v.HP -= dmg
		v.LastDmg = s.worldTime
		sg.HP = math.Max(0, sg.HP-dmg)
		sg.LastDmg = s.worldTime
		sg.Flash = 0.14
		if v.HP <= 0 || sg.HP <= 0 {
			s.killCreature(v, att)
		}
	} else {
		sg.HP -= dmg
		sg.LastDmg = s.worldTime
		sg.Flash = 0.14
		if sg.HP <= 0 {
			s.severTail(v, idx, att)
		}
	}
}

func (s *GameServer) fireBullet(owner *Creature, x, y, ang float64, kind string, ds float64) {
	cls := Classes[owner.ClassID]
	spread := 0.0
	if cls.Spread > 0 {
		spread = randRange(-cls.Spread, cls.Spread)
	}
	shotAng := ang + spread
	sp := 400 * (1 + float64(owner.Stats.BulletSpeed)*0.13) * cls.BulletSpeedMult
	dmg := (14 + float64(owner.Stats.Damage)*6.5) * cls.DamageMult * ds
	rad := cls.BulletRadius
	if ds < 0.85 {
		rad *= 0.8
	}
	life := 1.12 * cls.RangeMult
	pierce := cls.BulletPierce
	col := owner.Color
	isRail := false
	switch kind {
	case "sniper_turret":
		sp *= 1.15
		life *= 1.1
		rad = 5.2
	case "heavy_turret":
		dmg *= 1.12
		rad = 7.8
	case "rail":
		sp *= 1.25
		dmg *= 1.3
		pierce = 5
		if owner.Client != nil {
			col = "#72f0ff"
		} else {
			col = "#ff7373"
		}
		isRail = true
	case "rail_turret":
		sp *= 1.08
		dmg *= 0.85
		pierce = 2
		if owner.Client != nil {
			col = "#72f0ff"
		} else {
			col = "#ff7373"
		}
		isRail = true
		rad = 5.4
	case "heavy_twin":
		dmg *= 1.15
		rad = 9.2
	case "machine", "gatling":
		sp *= randRange(0.96, 1.06)
	case "machine_turret", "gatling_turret":
		rad = 4.4
		dmg *= 0.9
	}
	out := "#4a0b0b"
	if owner.Client != nil {
		out = "#0b2454"
	}
	if len(s.bullets) > MaxBullets {
		s.bullets = s.bullets[1:]
	}
	var hits map[int]bool
	if pierce > 1 {
		hits = make(map[int]bool)
	}
	s.bullets = append(s.bullets, &Bullet{
		OwnerID: owner.ID, TeamID: owner.TeamID, TeamColorID: owner.TeamColorID,
		X: x, Y: y, VX: math.Cos(shotAng) * sp, VY: math.Sin(shotAng) * sp,
		Damage: dmg, Radius: rad, Life: life, Pierce: pierce, HitIDs: hits,
		Color: col, Outline: out, IsRail: isRail,
	})
}

func (s *GameServer) findTarget(owner *Creature, ox, oy, rng float64) (float64, float64, bool) {
	r2 := rng * rng
	bestScore := math.Inf(1)
	bx, by, found := 0.0, 0.0, false
	for _, o := range s.creatures {
		if o.Dead || o.ID == owner.ID || (owner.TeamID > 0 && o.TeamID == owner.TeamID) {
			continue
		}
		dx := math.Max(o.MinX-ox, math.Max(0, ox-o.MaxX))
		dy := math.Max(o.MinY-oy, math.Max(0, oy-o.MaxY))
		if dx*dx+dy*dy > r2 {
			continue
		}
		tx, ty, bd := o.X, o.Y, distSq(ox, oy, o.X, o.Y)
		for i := 2; i < len(o.Segments); i += 2 {
			d := distSq(ox, oy, o.Segments[i].X, o.Segments[i].Y)
			if d < bd {
				bd = d
				tx = o.Segments[i].X
				ty = o.Segments[i].Y
			}
		}
		if bd <= r2 {
			sc := math.Sqrt(bd) * 0.52
			if sc < bestScore {
				bestScore = sc
				bx, by, found = tx, ty, true
			}
		}
	}
	for _, v := range s.oreVeins {
		d2 := distSq(ox, oy, v.X, v.Y)
		if d2 <= r2 {
			mult := 1.0
			if v.Type == "royal" {
				mult = 0.72
			} else if v.Type == "gold" {
				mult = 0.8
			}
			sc := math.Sqrt(d2) * mult
			if sc < bestScore {
				bestScore = sc
				bx, by, found = v.X, v.Y, true
			}
		}
	}
	return bx, by, found
}

func (s *GameServer) damageVein(idx int, amt float64, att *Creature) {
	v := s.oreVeins[idx]
	v.HP -= amt
	v.Flash = 1
	if v.HP > 0 {
		return
	}
	s.oreVeins = append(s.oreVeins[:idx], s.oreVeins[idx+1:]...)
	s.terrain.Carve(v.X, v.Y, v.R*1.45)
	mult := v.XPMult
	if mult <= 0 {
		mult = 1
	}
	totalXp := v.Def.XP * mult
	totalMass := v.Def.Mass * mult
	if att != nil && !att.Dead {
		s.grantXP(att, totalXp*0.65, totalMass*0.35)
	}
	n := 3
	switch v.Type {
	case "royal":
		n = 9
	case "gold":
		n = 6
	case "amethyst":
		n = 4
	}
	ov := (totalMass * 0.68) / float64(n)
	for k := 0; k < n; k++ {
		oc := v.Def.Color
		if v.IsRainbow {
			oc = rainbowColor(s.worldTime*180+float64(k)*45+v.RainbowPhase, 95, 58)
		}
		s.spawnOrb(v.X+randRange(-14, 14), v.Y+randRange(-14, 14), ov, oc, clamp(5.5+ov*0.14, 5.5, 11), 0, 0)
	}
	s.spawnVein("")
}

func (s *GameServer) updateBotAI(c *Creature, dt float64) {
	if c.Level >= 15 && c.ClassID == "digger" {
		s.evolve(c, c.AIBranch)
	} else if c.Level >= 30 && Classes[c.ClassID].Tier == 1 && len(Classes[c.ClassID].EvolvesTo) > 0 {
		s.evolve(c, Classes[c.ClassID].EvolvesTo[0])
	}
	if c.SkillPoints > 0 {
		pref := []string{"reload", "damage", "bulletSpeed", "speed", "drill", "hp"}
		if c.AIBranch == "twin_drill" {
			pref = []string{"drill", "hp", "speed", "damage", "reload", "bulletSpeed"}
		} else if c.AIBranch == "sniper_worm" {
			pref = []string{"damage", "reload", "bulletSpeed", "drill", "speed", "hp"}
		}
		for _, k := range pref {
			if s.upgradeStat(c, k) {
				break
			}
		}
	}
	c.AITimer -= dt
	dc := math.Hypot(c.X, c.Y)
	if dc > ArenaRadius-280 {
		c.TargetAngle = math.Atan2(-c.Y, -c.X)
		c.AIBoost = c.Mass > 160 && dc > ArenaRadius-160
		return
	}
	if c.AITimer <= 0 {
		c.AITimer = randRange(0.28, 0.58)
		c.AIBoost = false
		var threat, prey *Creature
		td, pd := math.Inf(1), math.Inf(1)
		for _, o := range s.creatures {
			if o.Dead || o.ID == c.ID {
				continue
			}
			d := dist(c.X, c.Y, o.X, o.Y)
			if d < 620 {
				if o.Mass > c.Mass*1.15 {
					if d < td {
						td = d
						threat = o
					}
				} else if o.HP/o.MaxHP < 0.45 || c.Mass > o.Mass*1.25 {
					if d < pd {
						pd = d
						prey = o
					}
				}
			}
		}
		if c.HP/c.MaxHP < 0.36 && threat != nil {
			a := math.Atan2(c.Y-threat.Y, c.X-threat.X)
			c.AITx = c.X + math.Cos(a)*500
			c.AITy = c.Y + math.Sin(a)*500
			c.AIBoost = c.Mass > 140
		} else if prey != nil && pd < 480 {
			c.AITx = prey.X + math.Cos(prey.Angle)*60
			c.AITy = prey.Y + math.Sin(prey.Angle)*60
			c.AIBoost = pd < 290 && c.Mass > 170
		} else {
			bs, bx, by, ok := -1.0, c.X, c.Y, false
			for _, o := range s.orbs {
				d := dist(c.X, c.Y, o.X, o.Y)
				if d < 360 {
					sc := (o.Value * 4.2) / (d + 40)
					if sc > bs {
						bs, bx, by, ok = sc, o.X, o.Y, true
					}
				}
			}
			for _, v := range s.oreVeins {
				d := dist(c.X, c.Y, v.X, v.Y)
				if d < 1050 {
					sc := (v.Def.XP * 1.45) / (d + 130)
					if sc > bs {
						bs, bx, by, ok = sc, v.X, v.Y, true
					}
				}
			}
			if ok {
				c.AITx, c.AITy = bx, by
				c.AIBoost = c.Mass > 220 && dist(c.X, c.Y, bx, by) > 190 && rand.Float64() < 0.3
			} else {
				wa := c.Angle + randRange(-1, 1)
				c.AITx = clamp(c.X+math.Cos(wa)*420, -ArenaRadius+400, ArenaRadius-400)
				c.AITy = clamp(c.Y+math.Sin(wa)*420, -ArenaRadius+400, ArenaRadius-400)
			}
		}
	}
	c.TargetAngle = math.Atan2(c.AITy-c.Y, c.AITx-c.X)
}

func (s *GameServer) findCreatureByID(id int) *Creature {
	for _, c := range s.creatures {
		if c.ID == id {
			return c
		}
	}
	return nil
}

func (s *GameServer) step(dt float64) {
	s.worldTime += dt
	s.terrain.UpdateRegen(dt, s.creatures)

	for i := len(s.botRespawns) - 1; i >= 0; i-- {
		s.botRespawns[i] -= dt
		if s.botRespawns[i] <= 0 {
			s.botRespawns = append(s.botRespawns[:i], s.botRespawns[i+1:]...)
			used := make(map[string]bool)
			for _, k := range s.creatures {
				used[k.Name] = true
			}
			var pool []string
			for _, n := range BotNames {
				bn := "[bot] " + n
				if !used[bn] {
					pool = append(pool, bn)
				}
			}
			bname := ""
			if len(pool) > 0 {
				bname = pool[rand.Intn(len(pool))]
			} else {
				bname = fmt.Sprintf("[bot] %s%d", BotNames[rand.Intn(len(BotNames))], randInt(10, 99))
			}
			b := s.createCreature(bname, EnemyColor, nil)
			bx := float64(randInt(0, 600))
			if bx > 0 {
				s.grantXP(b, bx, math.Round(bx*0.45))
			}
		}
	}
	if len(s.oreVeins) < MaxVeins && rand.Float64() < dt*8 {
		s.spawnVein("")
	}

	alive := s.creatures[:0]
	for _, c := range s.creatures {
		if c.Dead {
			continue
		}
		alive = append(alive, c)
		cls := Classes[c.ClassID]
		if c.Invuln > 0 {
			c.Invuln -= dt
		}
		if c.Flash > 0 {
			c.Flash -= dt
		}
		if c.Recoil > 0 {
			c.Recoil = math.Max(0, c.Recoil-dt*28)
		}
		if s.worldTime-c.LastDmg > 3 && c.HP < c.MaxHP {
			c.HP = math.Min(c.MaxHP, c.HP+(5.5+float64(c.Stats.HP)*2.4+float64(c.Level)*0.35)*dt)
		}

		isPlayerActive := c.Client != nil
		if isPlayerActive {
			if c.Input.MoveActive {
				c.TargetAngle = c.Input.MoveAngle
			} else {
				c.TargetAngle = c.Angle
			}
			c.Boosting = c.Input.Space && c.Mass > 115
		} else {
			s.updateBotAI(c, dt)
			c.Boosting = c.AIBoost && c.Mass > 125
		}
		if c.OilBoostTimer > 0 {
			c.OilBoostTimer = math.Max(0, c.OilBoostTimer-dt)
		}
		if c.OilSlowTimer > 0 {
			c.OilSlowTimer = math.Max(0, c.OilSlowTimer-dt)
		}
		forcedOilBoost := c.OilBoostTimer > 0
		if forcedOilBoost {
			c.Boosting = true
		}

		turnRate := 4.8
		if c.Boosting {
			turnRate = 5.6
		}
		c.Angle = lerpAngle(c.Angle, c.TargetAngle, math.Min(1, dt*turnRate))
		c.HeadR = getHeadR(c)
		dReach := c.HeadR * 1.15
		dxT := c.X + math.Cos(c.Angle)*dReach
		dyT := c.Y + math.Sin(c.Angle)*dReach
		tR := c.HeadR * cls.DrillWidthMult
		hard := s.terrain.SampleHardness(dxT, dyT, tR)
		slow := 1.0
		if hard > 0 {
			boostBonus := 0.0
			if c.Boosting {
				boostBonus = 0.25
			}
			effHard := hard
			if cls.IgnoreTerrainSlow {
				effHard = hard * 0.25
			}
			slow = clamp(1/(1+effHard*0.72/(1+float64(c.Stats.Drill)*0.18+boostBonus)), 0.2, 1)
		}
		if c.OilSlowTimer > 0 {
			slow *= 0.82
		}
		sp := (205 + float64(c.Stats.Speed)*17) * slow
		if c.Boosting {
			sp *= 1.56
		}
		c.X += math.Cos(c.Angle) * sp * dt
		c.Y += math.Sin(c.Angle) * sp * dt

		dc := math.Hypot(c.X, c.Y)
		maxD := ArenaRadius - c.HeadR - 6
		if dc > maxD {
			c.X = c.X / dc * maxD
			c.Y = c.Y / dc * maxD
		}

		if c.Boosting && !forcedOilBoost {
			dr := math.Max(11, 18-float64(c.Stats.Speed)*0.7) * dt
			c.Mass = math.Max(100, c.Mass-dr)
			c.BoostAccum += dr
			if c.BoostAccum >= 11 {
				c.BoostAccum -= 11
				tl := c.Segments[len(c.Segments)-1]
				s.spawnOrb(tl.X+randRange(-5, 5), tl.Y+randRange(-5, 5), 7.5, c.Highlight, 5.2, c.ID, 0.9)
			}
		}
		spinTarget := 10.0
		if c.Boosting {
			spinTarget = 28
		} else if hard > 0 {
			spinTarget = 22
		}
		c.DrillSpin = lerp(c.DrillSpin, spinTarget, math.Min(1, dt*8))
		c.DrillPhase += c.DrillSpin * dt

		res := s.terrain.Carve(dxT, dyT, tR)
		rb := s.terrain.Carve(c.X, c.Y, c.HeadR*1.04)
		dug := res.Count + rb.Count
		if cls.DrillType == "twin" || cls.DrillType == "triple" || cls.DrillType == "triple_narrow" {
			soMult, rsMult := 0.65, 0.72
			if cls.DrillType == "triple" {
				soMult, rsMult = 0.95, 0.85
			} else if cls.DrillType == "triple_narrow" {
				soMult, rsMult = 0.62, 0.55
			}
			so := c.HeadR * soMult
			px, py := -math.Sin(c.Angle)*so, math.Cos(c.Angle)*so
			rs := c.HeadR * rsMult
			dug += s.terrain.Carve(dxT+px, dyT+py, rs).Count + s.terrain.Carve(dxT-px, dyT-py, rs).Count
		}
		if dug > 0 {
			c.Dug += dug
			// Accumulate per-type rewards across head + body carve
			var totCnt [7]int
			for ti := 1; ti < 7; ti++ {
				totCnt[ti] = res.TypeCnt[ti] + rb.TypeCnt[ti]
			}
			xpGain, massGain := 0.0, 0.0
			if totCnt[1] > 0 {
				xpGain += float64(totCnt[1]) * 2.1
				massGain += float64(totCnt[1]) * 0.85
			}
			if totCnt[2] > 0 {
				xpGain += float64(totCnt[2]) * 4.2
				massGain += float64(totCnt[2]) * 1.5
			}
			if totCnt[3] > 0 {
				xpGain += float64(totCnt[3]) * 6.5
				massGain += float64(totCnt[3]) * 2.4
			}
			if totCnt[4] > 0 {
				xpGain += float64(totCnt[4]) * 420.0
				massGain += float64(totCnt[4]) * 170.0
			}
			if totCnt[5] > 0 {
				xpGain += float64(totCnt[5]) * 4.2
				massGain += float64(totCnt[5]) * 1.5
				c.SmolderTimer = randRange(4.0, 6.0)
			}
			if totCnt[6] > 0 {
				xpGain += float64(totCnt[6]) * 546.0
				massGain += float64(totCnt[6]) * 221.0
				c.OilSlowTimer = 1.0
				c.OilBoostTimer = randRange(2.0, 3.0)
			}
			extra := dug - (totCnt[1] + totCnt[2] + totCnt[3] + totCnt[4] + totCnt[5] + totCnt[6])
			if extra > 0 {
				xpGain += float64(extra) * 2.1
				massGain += float64(extra) * 0.85
			}
			s.grantXP(c, xpGain, massGain)
		}
		// Smoldering peat/coal buff: drip residual XP & mass when not digging hard rock
		if c.SmolderTimer > 0 {
			c.SmolderTimer = math.Max(0, c.SmolderTimer-dt)
			if hard <= 1.0 {
				s.grantXP(c, 5.5*dt, 2.0*dt)
			}
		}
		// Drill overheat & quadratic damage
		if hard > 1.0 {
			coolMit := 1.0 + float64(c.Stats.Drill)*0.08
			heatRate := ((hard - 1.0) * 0.085) / coolMit
			c.DrillHeat = math.Min(1.6, c.DrillHeat+heatRate*dt)
			if c.DrillHeat > 0.8 {
				h := c.DrillHeat - 0.8
				dmg := h * h * 4.5 * (hard / 3.0) * dt
				s.applyDmg(c, dmg, nil, 0)
			}
		} else {
			c.DrillHeat = math.Max(0, c.DrillHeat-dt*0.65)
		}

		tSegs := getTargetSegs(c)
		for len(c.Segments) < tSegs {
			tl := c.Segments[len(c.Segments)-1]
			ni := len(c.Segments)
			nsg := Segment{X: tl.X, Y: tl.Y, R: getSegR(c, ni, tSegs), Angle: tl.Angle, TurretAngle: tl.Angle, Reload: randRange(0.2, 0.8)}
			initSegHp(c, &nsg, ni, tSegs)
			c.Segments = append(c.Segments, nsg)
		}
		if len(c.Segments) > tSegs && len(c.Segments) > MinSegments {
			c.Segments = c.Segments[:tSegs]
		}

		c.Segments[0].X, c.Segments[0].Y, c.Segments[0].R, c.Segments[0].Angle = c.X, c.Y, c.HeadR, c.Angle
		if c.Segments[0].Flash > 0 {
			c.Segments[0].Flash = math.Max(0, c.Segments[0].Flash-dt)
		}
		mnX, mxX := c.X-c.HeadR, c.X+c.HeadR
		mnY, mxY := c.Y-c.HeadR, c.Y+c.HeadR
		tot := len(c.Segments)
		const maxBend = 0.42
		for idx := 1; idx < tot; idx++ {
			pr := &c.Segments[idx-1]
			sg := &c.Segments[idx]
			sg.R = getSegR(c, idx, tot)
			sd := (pr.R + sg.R) * 0.57
			d := math.Hypot(sg.X-pr.X, sg.Y-pr.Y)
			dir := pr.Angle
			if d > 0.001 {
				dir = math.Atan2(pr.Y-sg.Y, pr.X-sg.X)
			}
			diff := angleDiff(pr.Angle, dir)
			if diff > maxBend {
				dir = pr.Angle + maxBend
			} else if diff < -maxBend {
				dir = pr.Angle - maxBend
			}
			sg.Angle = dir
			sg.X = pr.X - math.Cos(dir)*sd
			sg.Y = pr.Y - math.Sin(dir)*sd
			if sg.Recoil > 0 {
				sg.Recoil = math.Max(0, sg.Recoil-dt*24)
			}
			if sg.Flash > 0 {
				sg.Flash = math.Max(0, sg.Flash-dt)
			}
			if s.worldTime-sg.LastDmg > 3 && sg.HP < sg.MaxHP {
				sg.HP = math.Min(sg.MaxHP, sg.HP+(4.5+float64(c.Stats.HP)*1.8+float64(c.Level)*0.25)*dt)
			}
			if sg.X-sg.R < mnX {
				mnX = sg.X - sg.R
			}
			if sg.X+sg.R > mxX {
				mxX = sg.X + sg.R
			}
			if sg.Y-sg.R < mnY {
				mnY = sg.Y - sg.R
			}
			if sg.Y+sg.R > mxY {
				mxY = sg.Y + sg.R
			}
		}
		c.MinX, c.MaxX, c.MinY, c.MaxY = mnX, mxX, mnY, mxY

		vis := getVision(c) * 0.85
		rlB := math.Max(0.18, 0.58*math.Pow(0.87, float64(c.Stats.Reload))) * cls.ReloadMult
		c.Reload -= dt
		firing := isPlayerActive && (c.Input.LMB || c.Input.AutoFire)
		tx, ty, hasTarget := 0.0, 0.0, false
		if !isPlayerActive {
			c.HeadScanTimer -= dt
			if c.HeadScanTimer <= 0 {
				c.HeadTargetX, c.HeadTargetY, c.HeadHasTarget = s.findTarget(c, c.X, c.Y, vis)
				c.HeadScanTimer = randRange(0.25, 0.5)
			}
			tx, ty, hasTarget = c.HeadTargetX, c.HeadTargetY, c.HeadHasTarget
		}
		headAim := c.Angle
		aimSpeed := 12.0
		if isPlayerActive {
			headAim = math.Atan2(c.Input.WY-c.Y, c.Input.WX-c.X)
			aimSpeed = 18
		} else if hasTarget {
			headAim = math.Atan2(ty-c.Y, tx-c.X)
		}
		c.TurretAngle = lerpAngle(c.TurretAngle, headAim, math.Min(1, dt*aimSpeed))
		if cls.HeadWeapon == "heavy_twin" && c.TripletStage == 1 {
			c.TripletSubTimer -= dt
			if c.TripletSubTimer <= 0 {
				ba := c.TurretAngle
				md := c.HeadR + 12
				side := c.HeadR * 0.42
				px, py := -math.Sin(ba)*side, math.Cos(ba)*side
				s.fireBullet(c, c.X+math.Cos(ba)*(md-2)+px, c.Y+math.Sin(ba)*(md-2)+py, ba, cls.HeadWeapon, 0.92)
				s.fireBullet(c, c.X+math.Cos(ba)*(md-2)-px, c.Y+math.Sin(ba)*(md-2)-py, ba, cls.HeadWeapon, 0.92)
				c.Recoil = 7.5
				c.TripletStage = 0
			}
		}
		if ((isPlayerActive && firing) || (!isPlayerActive && hasTarget)) && c.Reload <= 0 {
			c.Reload = rlB
			c.Recoil = 5
			if cls.HeadWeapon == "rail" || cls.HeadWeapon == "heavy_twin" {
				c.Recoil = 8
			} else if cls.HeadWeapon == "gatling" || cls.HeadWeapon == "machine" {
				c.Recoil = 3.5
			}
			ba := c.TurretAngle
			md := c.HeadR + 12
			if cls.HeadWeapon == "sniper" || cls.HeadWeapon == "rail" {
				md = c.HeadR + 22
			}
			if cls.HeadWeapon == "heavy_twin" {
				s.fireBullet(c, c.X+math.Cos(ba)*(md+4), c.Y+math.Sin(ba)*(md+4), ba, cls.HeadWeapon, 1.0)
				subTicks := clamp(rlB*0.42, 10.0/PhysicsHz, 20.0/PhysicsHz)
				c.TripletStage = 1
				c.TripletSubTimer = subTicks
				c.Reload = math.Max(rlB*1.15, subTicks*2.0)
			} else if cls.HeadWeapon == "twin" {
				c.TwinAlt ^= 1
				side := 7.0
				if c.TwinAlt == 0 {
					side = -side
				}
				px, py := -math.Sin(ba)*side, math.Cos(ba)*side
				s.fireBullet(c, c.X+math.Cos(ba)*md+px, c.Y+math.Sin(ba)*md+py, ba, cls.HeadWeapon, 1)
				c.Reload = rlB * 0.65
			} else if cls.HeadWeapon == "gatling" {
				c.GatlingAlt = (c.GatlingAlt + 1) % 3
				off := float64(c.GatlingAlt-1) * c.HeadR * 0.28
				px, py := -math.Sin(ba)*off, math.Cos(ba)*off
				s.fireBullet(c, c.X+math.Cos(ba)*(md+2)+px, c.Y+math.Sin(ba)*(md+2)+py, ba, cls.HeadWeapon, 1)
			} else {
				s.fireBullet(c, c.X+math.Cos(ba)*md, c.Y+math.Sin(ba)*md, ba, cls.HeadWeapon, 1)
			}
		}

		for idx := cls.TurretInterval; idx < tot; idx += cls.TurretInterval {
			sg := &c.Segments[idx]
			sg.Reload -= dt
			sMult := 1.48
			if cls.SegmentWeapon == "gatling_turret" {
				sMult = 2.2
			} else if cls.SegmentWeapon == "machine_turret" {
				sMult = 1.85
			}
			rec := 4.0
			if cls.SegmentWeapon == "gatling_turret" || cls.SegmentWeapon == "machine_turret" {
				rec = 2.5
			}
			if isPlayerActive {
				sg.TurretAngle = lerpAngle(sg.TurretAngle, math.Atan2(c.Input.WY-sg.Y, c.Input.WX-sg.X), math.Min(1, dt*18))
				if firing && sg.Reload <= 0 {
					sg.Reload = rlB * sMult
					sg.Recoil = rec
					if cls.SegmentWeapon == "gatling_turret" {
						sg.Alt ^= 1
						side := sg.R * 0.24
						if sg.Alt == 0 {
							side = -side
						}
						px, py := -math.Sin(sg.TurretAngle)*side, math.Cos(sg.TurretAngle)*side
						s.fireBullet(c, sg.X+math.Cos(sg.TurretAngle)*(sg.R*0.9+6)+px, sg.Y+math.Sin(sg.TurretAngle)*(sg.R*0.9+6)+py, sg.TurretAngle, cls.SegmentWeapon, 0.58)
					} else {
						s.fireBullet(c, sg.X+math.Cos(sg.TurretAngle)*(sg.R*0.9+6), sg.Y+math.Sin(sg.TurretAngle)*(sg.R*0.9+6), sg.TurretAngle, cls.SegmentWeapon, 0.62)
					}
				}
			} else {
				sr := 360 * cls.RangeMult
				if cls.SegmentWeapon == "sniper_turret" || cls.SegmentWeapon == "rail_turret" {
					sr = vis * 0.85
				}
				sg.ScanTimer -= dt
				if sg.ScanTimer <= 0 {
					sg.TargetX, sg.TargetY, sg.HasTarget = s.findTarget(c, sg.X, sg.Y, sr)
					sg.ScanTimer = randRange(0.25, 0.5)
				}
				if sg.HasTarget {
					sg.TurretAngle = lerpAngle(sg.TurretAngle, math.Atan2(sg.TargetY-sg.Y, sg.TargetX-sg.X), math.Min(1, dt*12))
					if sg.Reload <= 0 {
						sg.Reload = rlB * sMult
						sg.Recoil = rec
						s.fireBullet(c, sg.X+math.Cos(sg.TurretAngle)*(sg.R*0.9+6), sg.Y+math.Sin(sg.TurretAngle)*(sg.R*0.9+6), sg.TurretAngle, cls.SegmentWeapon, 0.62)
					}
				} else {
					sg.TurretAngle = lerpAngle(sg.TurretAngle, sg.Angle, dt*4)
				}
			}
		}

		boostDps := 0.0
		if c.Boosting {
			boostDps = 35
		}
		dDps := (68 + float64(c.Stats.Drill)*26 + boostDps) * cls.DrillDamageMult
		for vi := len(s.oreVeins) - 1; vi >= 0; vi-- {
			v := s.oreVeins[vi]
			mr := tR + v.R*0.9
			if distSq(dxT, dyT, v.X, v.Y) < mr*mr {
				s.damageVein(vi, dDps*dt, c)
				ov := c.HeadR + v.R*0.78 - dist(c.X, c.Y, v.X, v.Y)
				if ov > 0 {
					dd := dist(c.X, c.Y, v.X, v.Y)
					if dd == 0 {
						dd = 1
					}
					c.X += (c.X - v.X) / dd * ov * 0.45
					c.Y += (c.Y - v.Y) / dd * ov * 0.45
				}
			}
		}
	}
	s.creatures = alive

	// Creature collisions & drill combat
	for i := 0; i < len(s.creatures); i++ {
		a := s.creatures[i]
		if a.Dead {
			continue
		}
		ax := a.X + math.Cos(a.Angle)*a.HeadR*1.15
		ay := a.Y + math.Sin(a.Angle)*a.HeadR*1.15
		aBoost := 1.0
		if a.Boosting {
			aBoost = 1.25
		}
		aPow := (1 + float64(a.Stats.HP)*0.25 + float64(a.Stats.Drill)*0.35) * Classes[a.ClassID].DrillDamageMult * aBoost
		for j := 0; j < len(s.creatures); j++ {
			if i == j {
				continue
			}
			b := s.creatures[j]
			if b.Dead || a.MaxX < b.MinX || a.MinX > b.MaxX || a.MaxY < b.MinY || a.MinY > b.MaxY {
				continue
			}
			sameTeam := a.TeamID > 0 && a.TeamID == b.TeamID
			bPow := 1 + float64(b.Stats.HP)*0.32 + float64(b.Stats.Drill)*0.22
			for idx := 0; idx < len(b.Segments); idx++ {
				sg := &b.Segments[idx]
				hr := a.HeadR*0.92 + sg.R*0.85
				if distSq(ax, ay, sg.X, sg.Y) < hr*hr {
					if !sameTeam {
						bMult, aMult := 1.3, 0.82
						if idx == 0 {
							bMult, aMult = 1.15, 1.15
						}
						s.applyDmg(b, 48*aPow*dt*bMult, a, idx)
						s.applyDmg(a, (36*bPow/math.Max(0.75, aPow*0.65))*dt*aMult, b, 0)
						if aPow > bPow*1.12 && b.Mass > 110 && idx > 1 && rand.Float64() < dt*7 {
							b.Mass = math.Max(100, b.Mass-16)
							s.spawnOrb(sg.X+randRange(-12, 12), sg.Y+randRange(-12, 12), 11, b.Highlight, 6.2, 0, 0)
						}
					}
					d := dist(a.X, a.Y, sg.X, sg.Y)
					if d == 0 {
						d = 1
					}
					nx, ny := (a.X-sg.X)/d, (a.Y-sg.Y)/d
					ov := (a.HeadR + sg.R) - d
					if ov > 0 {
						if idx == 0 {
							a.X += nx * ov * 0.5
							a.Y += ny * ov * 0.5
							b.X -= nx * ov * 0.5
							b.Y -= ny * ov * 0.5
							b.Segments[0].X, b.Segments[0].Y = b.X, b.Y
						} else {
							a.X += nx * ov * 0.85
							a.Y += ny * ov * 0.85
							sg.X -= nx * ov * 0.15
							sg.Y -= ny * ov * 0.15
						}
						a.Segments[0].X, a.Segments[0].Y = a.X, a.Y
					}
					a.X += nx * 105 * dt
					a.Y += ny * 105 * dt
					if idx == 0 {
						b.X -= nx * 105 * dt
						b.Y -= ny * 105 * dt
						b.Segments[0].X, b.Segments[0].Y = b.X, b.Y
					}
					a.Segments[0].X, a.Segments[0].Y = a.X, a.Y
					break
				}
			}
			if !a.Dead && !b.Dead {
				for sa := 0; sa < len(a.Segments); sa++ {
					sga := &a.Segments[sa]
					for sb := 0; sb < len(b.Segments); sb++ {
						sgb := &b.Segments[sb]
						minD := sga.R + sgb.R
						dx, dy := sga.X-sgb.X, sga.Y-sgb.Y
						d2 := dx*dx + dy*dy
						if d2 < minD*minD {
							d := math.Sqrt(d2)
							if d < 0.001 {
								d = 0.001
							}
							ov := minD - d
							nx, ny := dx/d, dy/d
							wa, wb := 0.5, 0.5
							if sa == 0 && sb != 0 {
								wa, wb = 0.85, 0.15
							} else if sa != 0 && sb == 0 {
								wa, wb = 0.15, 0.85
							}
							if sa == 0 {
								a.X += nx * ov * wa
								a.Y += ny * ov * wa
								sga.X, sga.Y = a.X, a.Y
							} else {
								sga.X += nx * ov * wa
								sga.Y += ny * ov * wa
							}
							if sb == 0 {
								b.X -= nx * ov * wb
								b.Y -= ny * ov * wb
								sgb.X, sgb.Y = b.X, b.Y
							} else {
								sgb.X -= nx * ov * wb
								sgb.Y -= ny * ov * wb
							}
						}
					}
				}
			}
		}
	}

	// Bullets
	for i := len(s.bullets) - 1; i >= 0; i-- {
		b := s.bullets[i]
		px, py := b.X, b.Y
		b.X += b.VX * dt
		b.Y += b.VY * dt
		b.Life -= dt
		moveDist := math.Hypot(b.X-px, b.Y-py)
		stepSize := math.Max(1.5, b.Radius*0.25)
		steps := clampInt(int(math.Ceil(moveDist/stepSize)), 1, 32)
		stepDt := dt / float64(steps)
		pen := clamp((b.Radius/5.2)*0.9, 0.7, 2.2)
		if b.IsRail {
			pen *= 1.8
		}
		carveR := math.Max(3.0, b.Radius*0.55)
		hitRock := false
		for st := 1; st <= steps; st++ {
			t := float64(st) / float64(steps)
			sx := lerp(px, b.X, t)
			sy := lerp(py, b.Y, t)
			if cell := s.terrain.GetCell(sx, sy); cell > 0 {
				hitRock = true
				h := cellHardness(cell)
				s.terrain.Carve(sx, sy, carveR)
				// Heavy bullets (larger radius / rail) penetrate noticeably better
				drag := clamp(1.0-(h*0.225/pen)*stepDt*10.0, 0.35, 0.99)
				b.VX *= drag
				b.VY *= drag
				b.Damage *= clamp(1.0-(h*0.06/pen)*stepDt*10.0, 0.25, 0.995)
				b.Life -= (h * 1.125 / pen) * stepDt
				if math.Hypot(b.VX, b.VY) < 95.0 || b.Life <= 0 {
					b.X, b.Y = sx, sy
					b.Life = 0
					s.terrain.CarveBatch = append(s.terrain.CarveBatch, CarveItem{X: int(math.Round(sx)), Y: int(math.Round(sy)), R: int(math.Round(carveR))})
					break
				}
			}
			if hitRock {
				s.terrain.CarveBatch = append(s.terrain.CarveBatch, CarveItem{X: int(math.Round(sx)), Y: int(math.Round(sy)), R: int(math.Round(carveR))})
			}
		}
		if b.Life <= 0 || math.Hypot(b.X, b.Y) > ArenaRadius {
			s.bullets = append(s.bullets[:i], s.bullets[i+1:]...)
			continue
		}
		owner := s.findCreatureByID(b.OwnerID)
		rem := false
		for vi := len(s.oreVeins) - 1; vi >= 0; vi-- {
			v := s.oreVeins[vi]
			if b.HitIDs != nil && b.HitIDs[v.ID] {
				continue
			}
			rr := b.Radius + v.R
			if distSq(b.X, b.Y, v.X, v.Y) <= rr*rr {
				s.damageVein(vi, b.Damage, owner)
				if b.HitIDs != nil {
					b.HitIDs[v.ID] = true
				}
				b.Pierce--
				if b.Pierce <= 0 {
					s.bullets = append(s.bullets[:i], s.bullets[i+1:]...)
					rem = true
					break
				}
			}
		}
		if rem {
			continue
		}
		for _, c := range s.creatures {
			if c.Dead || c.ID == b.OwnerID || (b.TeamID > 0 && c.TeamID == b.TeamID) || (b.HitIDs != nil && b.HitIDs[c.ID]) {
				continue
			}
			if b.X+b.Radius < c.MinX || b.X-b.Radius > c.MaxX || b.Y+b.Radius < c.MinY || b.Y-b.Radius > c.MaxY {
				continue
			}
			for idx, sg := range c.Segments {
				rr := b.Radius + sg.R
				if distSq(b.X, b.Y, sg.X, sg.Y) <= rr*rr {
					mult := 0.88
					if idx == 0 {
						mult = 1.15
					}
					s.applyDmg(c, b.Damage*mult, owner, idx)
					if b.HitIDs != nil {
						b.HitIDs[c.ID] = true
					}
					b.Pierce--
					if b.Pierce <= 0 {
						s.bullets = append(s.bullets[:i], s.bullets[i+1:]...)
						rem = true
					}
					break
				}
			}
			if rem {
				break
			}
		}
	}

	for _, v := range s.oreVeins {
		v.Angle += v.Spin * dt
		if v.Flash > 0 {
			v.Flash = math.Max(0, v.Flash-dt*5)
		}
	}

	// Orbs
	decay := math.Pow(0.08, dt)
	for i := len(s.orbs) - 1; i >= 0; i-- {
		o := s.orbs[i]
		o.Life -= dt
		if o.Life <= 0 {
			s.orbs = append(s.orbs[:i], s.orbs[i+1:]...)
			continue
		}
		if o.NoTimer > 0 {
			o.NoTimer -= dt
		}
		o.VX *= decay
		o.VY *= decay
		o.X += o.VX * dt
		o.Y += o.VY * dt
		ate := false
		for _, c := range s.creatures {
			if c.Dead || (o.NoTimer > 0 && o.NoOwner == c.ID) {
				continue
			}
			mr := c.HeadR + 70
			d2 := distSq(o.X, o.Y, c.X, c.Y)
			if d2 < mr*mr {
				d := math.Sqrt(d2)
				if d == 0 {
					d = 1
				}
				p := (1-d/mr)*600 + 180
				o.X += (c.X - o.X) / d * p * dt
				o.Y += (c.Y - o.Y) / d * p * dt
				if d < c.HeadR+o.R*0.65 {
					s.grantXP(c, o.XP, o.Value)
					ate = true
					break
				}
			}
		}
		if ate {
			s.orbs = append(s.orbs[:i], s.orbs[i+1:]...)
		}
	}
}

type lbEntry struct {
	ID    int     `json:"id"`
	Name  string  `json:"name"`
	Color string  `json:"color"`
	Mass  int     `json:"mass"`
}

var classToID = map[string]uint8{
	"digger": 0, "twin_drill": 1, "sniper_worm": 2, "machine_worm": 3,
	"mega_borer": 4, "rail_serpent": 5, "gatling_serpent": 6,
}

var idToClass = []string{
	"digger", "twin_drill", "sniper_worm", "machine_worm",
	"mega_borer", "rail_serpent", "gatling_serpent",
}

var veinTypeToID = map[string]uint8{
	"amber": 0, "crystal": 1, "amethyst": 2, "gold": 3, "royal": 4,
}

var idToVeinType = []string{
	"amber", "crystal", "amethyst", "gold", "royal",
}

func colorToRGB24(hex string) uint32 {
	if len(hex) < 7 || hex[0] != '#' {
		return 0x24a8e6
	}
	n, err := strconv.ParseUint(hex[1:7], 16, 32)
	if err != nil {
		return 0x24a8e6
	}
	return uint32(n & 0xFFFFFF)
}

func putU16(b []byte, v uint16)          { binary.LittleEndian.PutUint16(b, v) }
func putU32(b []byte, v uint32)          { binary.LittleEndian.PutUint32(b, v) }
func putF32(b []byte, v float32)         { binary.LittleEndian.PutUint32(b, math.Float32bits(v)) }
func putI16(b []byte, v int16)           { putU16(b, uint16(v)) }
func putI32(b []byte, v int32)           { putU32(b, uint32(v)) }
func quantAngle(rad float64) int16       { return int16(math.Round(angleDiff(0, rad) / math.Pi * 32767.0)) }
func quantU16Coord(v float64) uint16     { return uint16(clamp(math.Round(v+ArenaRadius), 0, 65535)) }

// Binary message types:
// 0x01 = carveBatch: [1B type=1][2B count][count * (2B x, 2B y, 2B r)]
// 0x02 = state:
//   [1B type=2]
//   [4B worldTime f32]
//   [1B flags: bit0=hasPlayers, bit1=hasLb]
//   if hasPlayers: [2B players]
//   if hasLb: [1B lbCount] + entries([4B id][2B mass][3B rgb][1B nameLen][nameBytes])
//   [2B creatureCount] + creatures:
//     [4B id][1B classId][1B flags: bit0=boosting, bit1=flash, bit2=hasStats, bit3=hasEvo][1B level][1B skillPoints]
//     if hasEvo: [1B evoCount][evoCount * 1B classId]
//     [2B x][2B y][2B angle i16][2B turretAngle i16][2B drillPhase u16][2B headR u16(x10)]
//     [4B hp f32][4B maxHp f32][4B xp f32][4B xpNeeded f32][4B mass f32][4B peakMass f32][2B kills]
//     [1B nameLen][nameBytes] (sent when nameLen>0; for bots/static we still send compactly or 0 if unchanged)
//     if hasStats: [6B drill,speed,hp,damage,reload,bulletSpeed]
//     [2B segCount] + segs: [2B x][2B y][2B r(x10)][2B angle i16][2B turretAngle i16][2B recoil u16(x10)][2B hpPct u16(0..1000)][1B segFlash]
//   [2B orbCount] + orbs: [2B x][2B y][2B r(x10)][2B pulse u16][3B rgb]
//   [2B bulletCount] + bullets: [2B x][2B y][2B radius(x10)][4B ownerId]
//   [2B veinMetaCount] + veinMeta (only newly seen/changed veins):
//     [4B id][1B typeId][2B r(x10)][4B maxHp f32][1B flags: bit0=hasAura, bit1=isRainbow][2B rainbowPhase]
//   [2B veinStateCount] + veinState:
//     [4B id][2B x][2B y][2B angle i16][2B hpPct u16(0..1000)][1B flash(0..255)][2B po u16]
//   [2B removedVeinCount] + removedVeinIds([4B id])

func encodeCarveBatchBin(items []CarveItem) []byte {
	buf := make([]byte, 1+2+len(items)*6)
	buf[0] = 0x01
	putU16(buf[1:3], uint16(len(items)))
	off := 3
	for _, it := range items {
		putU16(buf[off:off+2], quantU16Coord(float64(it.X)))
		putU16(buf[off+2:off+4], quantU16Coord(float64(it.Y)))
		r := it.R
		if r < 0 {
			r = 0
		}
		if r > 65535 {
			r = 65535
		}
		putU16(buf[off+4:off+6], uint16(r))
		off += 6
	}
	return buf
}


func (s *GameServer) broadcast() {
	if len(s.clients) == 0 {
		s.terrain.CarveBatch = s.terrain.CarveBatch[:0]
		return
	}


	// Build leaderboard top 5
	sorted := make([]*Creature, 0, len(s.creatures))
	for _, c := range s.creatures {
		if !c.Dead {
			sorted = append(sorted, c)
		}
	}
	sort.Slice(sorted, func(i, j int) bool { return sorted[i].Mass > sorted[j].Mass })
	topN := 5
	if len(sorted) < topN {
		topN = len(sorted)
	}
	lb := make([]lbEntry, topN)
	var lbHash uint64 = 14695981039346656037
	for i := 0; i < topN; i++ {
		mass := int(math.Round(sorted[i].Mass))
		lb[i] = lbEntry{
			ID: sorted[i].ID, Name: sorted[i].Name,
			Color: sorted[i].Color, Mass: mass,
		}
		lbHash ^= uint64(sorted[i].ID) * 1099511628211
		lbHash ^= uint64(mass) * 1099511628211
	}
	plyCount := len(s.clients)

	for cl := range s.clients {
		if cl.KnownVeins == nil {
			cl.KnownVeins = make(map[int]uint32)
		}
		if cl.ActiveVeinIDs == nil {
			cl.ActiveVeinIDs = make(map[int]bool, 64)
		}
		vx, vy, zoom := 0.0, 0.0, 1.0
		var self *Creature
		if cl.CreatureID != 0 {
			self = s.findCreatureByID(cl.CreatureID)
		}
		if self != nil && !self.Dead {
			vx, vy = self.X, self.Y
			zoom = Classes[self.ClassID].Zoom
		} else if len(sorted) > 0 {
			vx, vy = sorted[0].X, sorted[0].Y
			zoom = Classes[sorted[0].ClassID].Zoom
		}
		vw := cl.ViewW
		if vw < 600 {
			vw = 1280
		}
		vh := cl.ViewH
		if vh < 400 {
			vh = 720
		}
		halfW := (vw/zoom)*0.55 + CullMargin
		halfH := (vh/zoom)*0.55 + CullMargin
		mnX, mxX := vx-halfW, vx+halfW
		mnY, mxY := vy-halfH, vy+halfH

		if len(s.terrain.CarveBatch) > 0 {
			cl.CarveBuf = cl.CarveBuf[:0]
			const carvePad = 300.0
			cMnX, cMxX := mnX-carvePad, mxX+carvePad
			cMnY, cMxY := mnY-carvePad, mxY+carvePad
			for _, it := range s.terrain.CarveBatch {
				fx, fy := float64(it.X), float64(it.Y)
				if fx >= cMnX && fx <= cMxX && fy >= cMnY && fy <= cMxY {
					cl.CarveBuf = append(cl.CarveBuf, it)
				}
			}
			if len(cl.CarveBuf) > 0 {
				cl.trySend(encodeCarveBatchBin(cl.CarveBuf))
			}
		}

		sendLb := (s.worldTime-cl.LastLbSent >= 0.6) || (cl.LastLbHash != lbHash)
		if sendLb {
			cl.LastLbSent = s.worldTime
			cl.LastLbHash = lbHash
		}
		sendPly := (cl.LastPlyCount != plyCount) || sendLb
		if sendPly {
			cl.LastPlyCount = plyCount
		}

		type visCreature struct {
			c          *Creature
			nameB      []byte
			hasStats   bool
			evoOptions []uint8
		}
		visCreatures := make([]visCreature, 0, len(s.creatures))
		segTotalBytes := 0
		creaturesBytes := 0
		for _, c := range s.creatures {
			if c.Dead {
				continue
			}
			if c.ID != cl.CreatureID && (c.MaxX < mnX || c.MinX > mxX || c.MaxY < mnY || c.MinY > mxY) {
				continue
			}
			nb := c.NameBytes
			hasStats := c.ID == cl.CreatureID
			var evoOpts []uint8
			if hasStats {
				avail := getAvailableEvolutions(c)
				for _, nid := range avail {
					if cid, ok := classToID[nid]; ok {
						evoOpts = append(evoOpts, cid)
					}
				}
			}
			hasTeam := c.TeamID > 0 && c.TeamColorID > 0
			sz := 4 + 1 + 1 + 1 + 1 + 12 + 28 + 2 + 1 + 1 + len(nb) + 2 + len(c.Segments)*15
			if hasStats {
				sz += 6
			}
			if len(evoOpts) > 0 {
				sz += 1 + len(evoOpts)
			}
			if hasTeam {
				sz += 5
			}
			creaturesBytes += sz
			segTotalBytes += len(c.Segments)
			visCreatures = append(visCreatures, visCreature{c: c, nameB: nb, hasStats: hasStats, evoOptions: evoOpts})
		}

		cl.VisOrbs = cl.VisOrbs[:0]
		for _, o := range s.orbs {
			if o.X < mnX || o.X > mxX || o.Y < mnY || o.Y > mxY {
				continue
			}
			cl.VisOrbs = append(cl.VisOrbs, o)
		}
		visOrbs := cl.VisOrbs

		cl.VisBullets = cl.VisBullets[:0]
		for _, b := range s.bullets {
			if b.X < mnX || b.X > mxX || b.Y < mnY || b.Y > mxY {
				continue
			}
			cl.VisBullets = append(cl.VisBullets, b)
		}
		visBullets := cl.VisBullets

		type veinMetaItem struct {
			v      *OreVein
			typeID uint8
			flags  uint8
		}
		cl.VisVeins = cl.VisVeins[:0]
		metaVeins := make([]veinMetaItem, 0, 8)
		clear(cl.ActiveVeinIDs)
		for _, v := range s.oreVeins {
			if v.X+v.R*2 < mnX || v.X-v.R*2 > mxX || v.Y+v.R*2 < mnY || v.Y-v.R*2 > mxY {
				continue
			}
			cl.VisVeins = append(cl.VisVeins, v)
			cl.ActiveVeinIDs[v.ID] = true
			typeID := veinTypeToID[v.Type]
			var flags uint8
			if v.HasAura {
				flags |= 1
			}
			if v.IsRainbow {
				flags |= 2
			}
			sig := uint32(typeID)<<24 | uint32(flags)<<16 | uint32(uint16(v.RainbowPhase))
			if prev, ok := cl.KnownVeins[v.ID]; !ok || prev != sig {
				cl.KnownVeins[v.ID] = sig
				metaVeins = append(metaVeins, veinMetaItem{v: v, typeID: typeID, flags: flags})
			}
		}
		visVeins := cl.VisVeins
		cl.RemovedVeins = cl.RemovedVeins[:0]
		for vid := range cl.KnownVeins {
			if !cl.ActiveVeinIDs[vid] {
				delete(cl.KnownVeins, vid)
				cl.RemovedVeins = append(cl.RemovedVeins, vid)
			}
		}
		removedVeins := cl.RemovedVeins

		lbBytes := 0
		lbEntriesB := make([][]byte, len(lb))
		if sendLb {
			lbBytes = 1
			for i, e := range lb {
				nb := []byte(e.Name)
				if len(nb) > 255 {
					nb = nb[:255]
				}
				eb := make([]byte, 4+4+3+1+len(nb))
				putU32(eb[0:4], uint32(e.ID))
				m := e.Mass
				if m < 0 {
					m = 0
				}
				putU32(eb[4:8], uint32(m))
				rgb := colorToRGB24(e.Color)
				eb[8] = byte(rgb >> 16)
				eb[9] = byte(rgb >> 8)
				eb[10] = byte(rgb)
				eb[11] = byte(len(nb))
				copy(eb[12:], nb)
				lbEntriesB[i] = eb
				lbBytes += len(eb)
			}
		}

		flags := uint8(0)
		plyBytes := 0
		if sendPly {
			flags |= 1
			plyBytes = 2
		}
		if sendLb {
			flags |= 2
		}

		totalLen := 1 + 4 + 1 + plyBytes + lbBytes +
			2 + creaturesBytes +
			2 + len(visOrbs)*11 +
			2 + len(visBullets)*11 +
			2 + len(metaVeins)*14 +
			2 + len(visVeins)*15 +
			2 + len(removedVeins)*4

		buf := make([]byte, totalLen)
		buf[0] = 0x02
		putF32(buf[1:5], float32(s.worldTime))
		buf[5] = flags
		off := 6
		if sendPly {
			pc := plyCount
			if pc > 65535 {
				pc = 65535
			}
			putU16(buf[off:off+2], uint16(pc))
			off += 2
		}
		if sendLb {
			buf[off] = byte(len(lbEntriesB))
			off++
			for _, eb := range lbEntriesB {
				copy(buf[off:], eb)
				off += len(eb)
			}
		}

		putU16(buf[off:off+2], uint16(len(visCreatures)))
		off += 2
		for _, vc := range visCreatures {
			c := vc.c
			putU32(buf[off:off+4], uint32(c.ID))
			buf[off+4] = classToID[c.ClassID]
			var cf uint8
			if c.Boosting {
				cf |= 1
			}
			if c.Flash > 0 {
				cf |= 2
			}
			if vc.hasStats {
				cf |= 4
			}
			if len(vc.evoOptions) > 0 {
				cf |= 8
			}
			hasTeam := c.TeamID > 0 && c.TeamColorID > 0
			if hasTeam {
				cf |= 16
			}
			buf[off+5] = cf
			buf[off+6] = byte(clampInt(c.Level, 0, 255))
			buf[off+7] = byte(clampInt(c.SkillPoints, 0, 255))
			putU16(buf[off+8:off+10], quantU16Coord(c.X))
			putU16(buf[off+10:off+12], quantU16Coord(c.Y))
			putI16(buf[off+12:off+14], quantAngle(c.Angle))
			putI16(buf[off+14:off+16], quantAngle(c.TurretAngle))
			putU16(buf[off+16:off+18], uint16(math.Mod(math.Max(0, c.DrillPhase)*100, 65535)))
			putU16(buf[off+18:off+20], uint16(clamp(math.Round(c.HeadR*10), 0, 65535)))
			putF32(buf[off+20:off+24], float32(c.HP))
			putF32(buf[off+24:off+28], float32(c.MaxHP))
			putF32(buf[off+28:off+32], float32(c.XP))
			putF32(buf[off+32:off+36], float32(c.XPNeeded))
			putF32(buf[off+36:off+40], float32(c.Mass))
			putF32(buf[off+40:off+44], float32(c.PeakMass))
			kills := c.Kills
			if kills < 0 {
				kills = 0
			}
			if kills > 65535 {
				kills = 65535
			}
			putU16(buf[off+44:off+46], uint16(kills))
			buf[off+46] = byte(clamp(math.Round(c.DrillHeat*255.0), 0, 255))
			off += 47
			buf[off] = byte(len(vc.nameB))
			off++
			copy(buf[off:], vc.nameB)
			off += len(vc.nameB)
			if vc.hasStats {
				buf[off] = byte(c.Stats.Drill)
				buf[off+1] = byte(c.Stats.Speed)
				buf[off+2] = byte(c.Stats.HP)
				buf[off+3] = byte(c.Stats.Damage)
				buf[off+4] = byte(c.Stats.Reload)
				buf[off+5] = byte(c.Stats.BulletSpeed)
				off += 6
			}
			if len(vc.evoOptions) > 0 {
				buf[off] = byte(len(vc.evoOptions))
				off++
				for _, eo := range vc.evoOptions {
					buf[off] = eo
					off++
				}
			}
			if hasTeam {
				buf[off] = c.TeamColorID
				putU32(buf[off+1:off+5], uint32(c.TeamID))
				off += 5
			}
			putU16(buf[off:off+2], uint16(len(c.Segments)))
			off += 2
			for _, sg := range c.Segments {
				putU16(buf[off:off+2], quantU16Coord(sg.X))
				putU16(buf[off+2:off+4], quantU16Coord(sg.Y))
				putU16(buf[off+4:off+6], uint16(clamp(math.Round(sg.R*10), 0, 65535)))
				putI16(buf[off+6:off+8], quantAngle(sg.Angle))
				putI16(buf[off+8:off+10], quantAngle(sg.TurretAngle))
				putU16(buf[off+10:off+12], uint16(clamp(math.Round(sg.Recoil*10), 0, 65535)))
				hpPct := uint16(clamp(math.Round((sg.HP/math.Max(1, sg.MaxHP))*1000), 0, 1000))
				putU16(buf[off+12:off+14], hpPct)
				var sf uint8
				if sg.Flash > 0 {
					sf = 1
				}
				buf[off+14] = sf
				off += 15
			}
		}

		putU16(buf[off:off+2], uint16(len(visOrbs)))
		off += 2
		for _, o := range visOrbs {
			putU16(buf[off:off+2], quantU16Coord(o.X))
			putU16(buf[off+2:off+4], quantU16Coord(o.Y))
			putU16(buf[off+4:off+6], uint16(clamp(math.Round(o.R*10), 0, 65535)))
			putU16(buf[off+6:off+8], uint16(math.Mod(math.Max(0, o.Pulse)*100, 65535)))
			rgb := colorToRGB24(o.Color)
			buf[off+8] = byte(rgb >> 16)
			buf[off+9] = byte(rgb >> 8)
			buf[off+10] = byte(rgb)
			off += 11
		}

		putU16(buf[off:off+2], uint16(len(visBullets)))
		off += 2
		for _, b := range visBullets {
			putU16(buf[off:off+2], quantU16Coord(b.X))
			putU16(buf[off+2:off+4], quantU16Coord(b.Y))
			putU16(buf[off+4:off+6], uint16(clamp(math.Round(b.Radius*10), 0, 65535)))
			putU32(buf[off+6:off+10], uint32(b.OwnerID))
			buf[off+10] = b.TeamColorID
			off += 11
		}

		putU16(buf[off:off+2], uint16(len(metaVeins)))
		off += 2
		for _, m := range metaVeins {
			putU32(buf[off:off+4], uint32(m.v.ID))
			buf[off+4] = m.typeID
			putU16(buf[off+5:off+7], uint16(clamp(math.Round(m.v.R*10), 0, 65535)))
			putF32(buf[off+7:off+11], float32(m.v.MaxHP))
			buf[off+11] = m.flags
			putU16(buf[off+12:off+14], uint16(clamp(math.Round(m.v.RainbowPhase), 0, 65535)))
			off += 14
		}

		putU16(buf[off:off+2], uint16(len(visVeins)))
		off += 2
		for _, v := range visVeins {
			putU32(buf[off:off+4], uint32(v.ID))
			putU16(buf[off+4:off+6], quantU16Coord(v.X))
			putU16(buf[off+6:off+8], quantU16Coord(v.Y))
			putI16(buf[off+8:off+10], quantAngle(v.Angle))
			hpPct := uint16(clamp(math.Round((v.HP/math.Max(1, v.MaxHP))*1000), 0, 1000))
			putU16(buf[off+10:off+12], hpPct)
			fl := byte(clamp(math.Round(v.Flash*255), 0, 255))
			buf[off+12] = fl
			putU16(buf[off+13:off+15], uint16(math.Mod(math.Max(0, v.PO)*100, 65535)))
			off += 15
		}

		putU16(buf[off:off+2], uint16(len(removedVeins)))
		off += 2
		for _, vid := range removedVeins {
			putU32(buf[off:off+4], uint32(vid))
			off += 4
		}

		cl.trySend(buf[:off])
	}
	s.terrain.CarveBatch = s.terrain.CarveBatch[:0]
	if s.teamsDirty || s.worldTime-s.lastTeamsMeta >= 0.5 {
		s.teamsDirty = false
		s.lastTeamsMeta = s.worldTime
		s.broadcastTeamsMeta()
	}
}

var upgrader = websocket.Upgrader{
	EnableCompression: true,
	CheckOrigin:      func(r *http.Request) bool { return true },
}

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "3000"
	}

	srv := NewGameServer()

	// Physics & broadcast loops
	go func() {
		physTicker := time.NewTicker(time.Second / PhysicsHz)
		bcastTicker := time.NewTicker(time.Second / BroadcastHz)
		defer physTicker.Stop()
		defer bcastTicker.Stop()
		last := time.Now()
		for {
			select {
			case now := <-physTicker.C:
				dt := now.Sub(last).Seconds()
				if dt > 0.05 {
					dt = 0.05
				}
				last = now
				srv.mu.Lock()
				if len(srv.clients) > 0 {
					srv.step(dt)
				}
				srv.mu.Unlock()
			case <-bcastTicker.C:
				srv.mu.Lock()
				srv.broadcast()
				srv.mu.Unlock()
			}
		}
	}()

	http.HandleFunc("/info", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Content-Type", "application/json")
		srv.mu.Lock()
		n := len(srv.clients)
		srv.mu.Unlock()
		_ = json.NewEncoder(w).Encode(map[string]any{
			"players":    n,
			"maxPlayers": MaxPlayers,
			"online":     true,
		})
	})

	http.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		srv.mu.Lock()
		full := len(srv.clients) >= MaxPlayers
		srv.mu.Unlock()
		if full {
			http.Error(w, "server full", http.StatusServiceUnavailable)
			return
		}
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		cl := &Client{
			Conn:  conn,
			Send:  make(chan []byte, 32),
			Name:  "Digger",
			ViewW: 1280,
			ViewH: 720,
		}
		srv.mu.Lock()
		srv.clients[cl] = true
		initMsg := make([]byte, 1+len(srv.terrain.Grid))
		initMsg[0] = 0x03
		copy(initMsg[1:], srv.terrain.Grid)
		srv.teamsDirty = true
		srv.mu.Unlock()
		cl.trySend(initMsg)

		// Writer goroutine
		go func() {
			defer cl.close()
			for msg := range cl.Send {
				msgType := websocket.TextMessage
				if len(msg) > 0 && (msg[0] == 0x01 || msg[0] == 0x02 || msg[0] == 0x03) {
					msgType = websocket.BinaryMessage
				}
				if err := conn.WriteMessage(msgType, msg); err != nil {
					return
				}
			}
		}()

		// Reader loop
		defer func() {
			srv.mu.Lock()
			srv.removeClientFromTeam(cl)
			if cl.CreatureID != 0 {
				if c := srv.findCreatureByID(cl.CreatureID); c != nil {
					c.Dead = true
				}
			}
			delete(srv.clients, cl)
			srv.mu.Unlock()
			cl.close()
		}()

		for {
			_, raw, err := conn.ReadMessage()
			if err != nil {
				return
			}
			var msg map[string]any
			if err := json.Unmarshal(raw, &msg); err != nil {
				continue
			}
			typ, _ := msg["type"].(string)
			switch typ {
			case "ping":
				pong, _ := json.Marshal(map[string]any{"type": "pong", "t": msg["t"]})
				cl.trySend(pong)
			case "join":
				name, _ := msg["name"].(string)
				if name == "" {
					name = "Digger"
				}
				if len([]rune(name)) > 16 {
					name = string([]rune(name)[:16])
				}
				cl.Name = name
				if vw, ok := msg["vw"].(float64); ok && vw > 100 {
					cl.ViewW = vw
				}
				if vh, ok := msg["vh"].(float64); ok && vh > 100 {
					cl.ViewH = vh
				}
				srv.mu.Lock()
				if cl.CreatureID != 0 {
					if old := srv.findCreatureByID(cl.CreatureID); old != nil {
						old.Dead = true
					}
				}
				nc := srv.createCreature(cl.Name, PlayerColor, cl)
				cl.CreatureID = nc.ID
				srv.mu.Unlock()
				spawnMsg, _ := json.Marshal(map[string]any{"type": "spawned", "id": nc.ID})
				cl.trySend(spawnMsg)
			case "input":
				srv.mu.Lock()
				if cl.CreatureID != 0 {
					if c := srv.findCreatureByID(cl.CreatureID); c != nil && !c.Dead {
						if v, ok := msg["wx"].(float64); ok {
							c.Input.WX = v
						}
						if v, ok := msg["wy"].(float64); ok {
							c.Input.WY = v
						}
						if v, ok := msg["lmb"].(bool); ok {
							c.Input.LMB = v
						}
						if v, ok := msg["space"].(bool); ok {
							c.Input.Space = v
						}
						if v, ok := msg["autoFire"].(bool); ok {
							c.Input.AutoFire = v
						}
						if v, ok := msg["moveActive"].(bool); ok {
							c.Input.MoveActive = v
						}
						if v, ok := msg["moveAngle"].(float64); ok {
							c.Input.MoveAngle = v
						}
					}
				}
				srv.mu.Unlock()
			case "upgrade":
				key, _ := msg["key"].(string)
				srv.mu.Lock()
				if cl.CreatureID != 0 {
					if c := srv.findCreatureByID(cl.CreatureID); c != nil && !c.Dead {
						srv.upgradeStat(c, key)
					}
				}
				srv.mu.Unlock()
			case "evolve":
				id, _ := msg["id"].(string)
				srv.mu.Lock()
				if cl.CreatureID != 0 {
					if c := srv.findCreatureByID(cl.CreatureID); c != nil && !c.Dead {
						srv.evolve(c, id)
					}
				}
				srv.mu.Unlock()
			case "createTeam":
				srv.mu.Lock()
				srv.createTeamForClient(cl)
				srv.broadcastTeamsMeta()
				srv.mu.Unlock()
			case "joinTeam":
				tid := 0
				if v, ok := msg["teamId"].(float64); ok {
					tid = int(v)
				}
				srv.mu.Lock()
				srv.joinTeamForClient(cl, tid)
				srv.broadcastTeamsMeta()
				srv.mu.Unlock()
			case "cycleTeam", "switchTeam":
				dir := 1
				if v, ok := msg["dir"].(float64); ok && v < 0 {
					dir = -1
				}
				srv.mu.Lock()
				srv.cycleTeamForClient(cl, dir)
				srv.broadcastTeamsMeta()
				srv.mu.Unlock()
			case "leaveTeam":
				srv.mu.Lock()
				srv.removeClientFromTeam(cl)
				srv.broadcastTeamsMeta()
				srv.mu.Unlock()
			}
		}
	})

	log.Printf("TERRADRILL.IO server listening on :%s", port)
	log.Fatal(http.ListenAndServe(":"+port, nil))
}
