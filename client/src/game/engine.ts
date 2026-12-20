import {gateImpact} from "./bosses";
import { bounty, clearBonus, waveInterest } from "./economy";
import { watchIncome } from "./watch";
import {siegeThreat,bossPace,bossPhase,bossDamage,bossInfo,type BossType} from './bosses';
// ============================================================
// Fantasy Tower Defense — Game Engine (Mega Expansion)
// ============================================================

import { nanoid } from 'nanoid';
import type {
  Enemy, Tower, Projectile, FloatingText, Particle,
  GameStats, AlliedUnit, ActiveAbility, ScreenShake,
  TowerType, EnemyType, TargetingMode, Difficulty, MapId
} from './types';
import {
  CELL_SIZE, GRID_COLS, GRID_ROWS, ENEMY_DEFINITIONS, TOWER_DEFINITIONS,
  WAVE_CONFIGS, STARTING_GOLD, STARTING_LIVES,
  getPathCells, MAP_CONFIGS, ABILITY_DEFINITIONS, DIFFICULTY_MULTIPLIERS,
  TOWER_SPECIALIZATIONS
} from './constants';
import {wardLife} from './weather';
import { campaignWave, formationPreview, settleCharter } from './campaign';
import { useHeroSkill, createGuard, updateGuards, blocked, order } from './guards';
import { prefersRanger, rollRewards, claimReward, applyTowerBoons, loadRank, type Reward } from './rewards';
import { SFX } from './audio';

const PHYSICAL_PROJECTILES = ['arrow', 'cannonball', 'bolt', 'boulder'];
const ARMOR_PHYSICAL_RESIST = 0.7; // armored enemies take 30% physical damage

export interface GameEngineState {
  lastStand?: boolean;
  campaignSeed?: number;
  charterResult?: boolean;
  trial?: BossType;
  arrivalId?: string;
  heroSkillWave?: number;
  heroShieldMs?: number;
  sorties?: number[];
  rewards: Reward[];
  recentOffers?: string[][];
  trophies?: string[];
  unlockedRank: number;
  boons: Record<string,number>;
  rallies: Record<string,{x:number;y:number}>;
  guardReturnMs:number;
  command: string|null;
  orderError:string;
  breach:{name:string;damage:number;left:number}|null;
  losses:Record<string,number>;
  siegeCast:{id:string;left:number;total:number}|null;
  exposedMs:number;
  exposedId:string|null;
  ranger:boolean;
  healWave:number;
  waveLosses:Record<string,number>;
  pulse?: {x:number;y:number;wave:number;left:number};
  ward:{x:number;y:number;wave:number;left:number;triggered:boolean}|null;
  boost:{id:string;wave:number;left:number}|null;
  fireMs:number;
  priorityId:string|null;
  repairWave:number;
  pendingWaves:number;
  enemies: Enemy[];
  towers: Tower[];
  projectiles: Projectile[];
  alliedUnits: AlliedUnit[];
  floatingTexts: FloatingText[];
  particles: Particle[];
  stats: GameStats;
  gameState: 'menu' | 'playing' | 'paused' | 'victory' | 'defeat';
  selectedTowerType: TowerType | null;
  selectedTowerId: string | null;
  waveInProgress: boolean;
  waveCountdown: number;
  spawnQueue: Array<{ type: EnemyType; delay: number; timer: number }>;
  pathCells: Set<string>;
  towerCells: Set<string>;
  powerSpots: Set<string>;
  abilities: ActiveAbility[];
  screenShake: ScreenShake;
  goldRushActive: boolean;
  goldRushTimer: number;
  mapId: MapId;
  difficulty: Difficulty;
  waypoints: Array<[number, number]>;
  endlessMode: boolean;
  speedMultiplier: number;
  bossHp: number;
  bossMaxHp: number;
  bossActive: boolean;
  nextWavePreview: Array<{ type: EnemyType; count: number }>;
  waveAnnouncement: { text: string; timer: number; maxTimer: number } | null;
  activeSynergies: Array<{ name: string; description: string }>;
}

function createAbilities(): ActiveAbility[] {
  return Object.values(ABILITY_DEFINITIONS).map(def => ({
    ...def,
    currentCooldown: 0,
    active: false,
    activeTimer: 0,
  }));
}

export function createInitialState(mapId: MapId = 'serpentine', difficulty: Difficulty = 'normal'): GameEngineState {
  const mapConfig = MAP_CONFIGS[mapId];
  const waypoints = mapConfig.waypoints as Array<[number, number]>;
  const diffMult = DIFFICULTY_MULTIPLIERS[difficulty];
  const powerSpots = new Set<string>(
    (mapConfig.powerSpots || []).map(([c, r]) => `${c},${r}`)
  );
  return {
    rewards:[],unlockedRank:0,boons:{},rallies:{},guardReturnMs:0,command:null,orderError:"",
    breach:null,losses:{},siegeCast:null,exposedMs:0,exposedId:null,ranger:false,healWave:-1,waveLosses:{},ward:null,boost:null,fireMs:0,priorityId:null,repairWave:-1,pendingWaves:0,
    enemies: [],
    towers: [],
    projectiles: [],
    alliedUnits: [],
    floatingTexts: [],
    particles: [],
    stats: {
      wave: 0,
      gold: Math.round(STARTING_GOLD * diffMult.gold),
      lives: diffMult.lives,
      score: 0,
      towersPlaced: 0,
      enemiesKilled: 0,
      totalWaves: WAVE_CONFIGS.length,
      damageDealt: 0,
      goldEarned: Math.round(STARTING_GOLD * diffMult.gold),
      wavesSurvived: 0,
      bossesKilled: 0,
      towerKills: {},
    },
    gameState: 'menu',
    selectedTowerType: null,
    selectedTowerId: null,
    waveInProgress: false,
    waveCountdown: 5000,
    spawnQueue: [],
    pathCells: getPathCells(waypoints),
    towerCells: new Set(),
    powerSpots,
    abilities: createAbilities(),
    screenShake: { intensity: 0, duration: 0, timer: 0 },
    goldRushActive: false,
    goldRushTimer: 0,
    mapId,
    difficulty,
    waypoints,
    endlessMode: false,
    speedMultiplier: 1,
    bossHp: 0,
    bossMaxHp: 0,
    bossActive: false,
    nextWavePreview: [],
    waveAnnouncement: null,
    activeSynergies: [],
  };
}

// ============================================================
// TOWER SYNERGY SYSTEM
// ============================================================

interface TowerSynergy {
  towers: [TowerType, TowerType];
  name: string;
  description: string;
  effect: 'damageMult' | 'slowEnhance' | 'splashBoost' | 'chainBoost';
  value: number; // multiplier for damage, etc.
  range: number; // proximity range in cells
}

const TOWER_SYNERGIES: TowerSynergy[] = [
  { towers: ['frost', 'ballista'], name: 'Shatter', description: 'Frozen enemies take 2x pierce damage', effect: 'damageMult', value: 2.0, range: 4 },
  { towers: ['frost', 'cannon'], name: 'Ice Blast', description: 'Frozen enemies take 1.5x splash damage', effect: 'damageMult', value: 1.5, range: 4 },
  { towers: ['lightning', 'tesla'], name: 'Overcharge', description: 'Chain lightning jumps to 3 extra targets', effect: 'chainBoost', value: 3, range: 3 },
  { towers: ['poison', 'mage'], name: 'Toxic Fire', description: 'Poisoned enemies take 1.5x magic damage', effect: 'damageMult', value: 1.5, range: 4 },
  { towers: ['frost', 'lightning'], name: 'Frostbolt', description: 'Frozen enemies take 1.8x lightning damage', effect: 'damageMult', value: 1.8, range: 4 },
  { towers: ['cannon', 'catapult'], name: 'Artillery', description: 'Splash radius increased by 30%', effect: 'splashBoost', value: 1.3, range: 3 },
  { towers: ['archer', 'ballista'], name: 'Marksman', description: 'Piercing bolts deal 1.4x damage', effect: 'damageMult', value: 1.4, range: 3 },
  { towers: ['mage', 'necromancer'], name: 'Dark Arts', description: 'Magic damage increased by 1.3x', effect: 'damageMult', value: 1.3, range: 4 },
];

export class GameEngine {
  private state: GameEngineState;
  private lastTime: number = 0;
  private animFrameId: number = 0;
  private onStateChange: (state: GameEngineState) => void;
  private renderCallback: ((state: GameEngineState, dt: number) => void) | null = null;
  private uiNotifyTimer: number = 0;
  private lastShotSfxAt: number = 0;
  private lastDeathSfxAt: number = 0;
  private charged=new Set<string>();
  private sprint:{id:string;left:number}|null=null;

  constructor(onStateChange: (state: GameEngineState) => void) {
    this.state = createInitialState();
    this.onStateChange = onStateChange;
  }

  getState(): GameEngineState { return this.state; }

  setRenderCallback(cb: (state: GameEngineState, dt: number) => void) {
    this.renderCallback = cb;
  }

  setStateChangeCallback(cb: (state: GameEngineState) => void) {
    this.onStateChange = cb;
  }

  preparing=false;
  beginPreparedBattle(){
    if(!this.preparing||this.state.gameState!=="playing")return;
    this.preparing=false;
    this.lastTime=performance.now();
    this.notify();
    this.loop(this.lastTime);
  }

  startGame(mapId: MapId = 'serpentine', difficulty: Difficulty = 'normal', trial?: BossType, prepare=false, lastStand=false) {
    cancelAnimationFrame(this.animFrameId);
    this.state = createInitialState(mapId, difficulty);
    if (!trial) this.state.campaignSeed = Math.floor(Math.random() * 0x100000000);
    this.state.gameState = 'playing';
    this.state.waveCountdown = 5500;
    this.charged.clear();this.sprint=null;
    if(!trial){
      this.state.unlockedRank=loadRank();
      this.state.ranger=this.state.unlockedRank>0 && prefersRanger();
      createGuard(this.state);
      if(lastStand){
        this.state.lastStand=true;
        Object.assign(this.state.stats,{wave:18,wavesSurvived:18,gold:6000,goldEarned:0});
        this.state.waveCountdown=0;
      }
    }
    if(trial){
      this.state.trial=trial;
      const wave=WAVE_CONFIGS.find(w=>w.bossType===trial)!.waveNumber;
      this.state.stats.gold=500+wave*115;
      this.state.stats.goldEarned=0;
      this.state.stats.lives=1;
      this.state.stats.totalWaves=1;
      this.state.waveCountdown=30000;
    }
    this.updateNextWavePreview();
    this.preparing=prepare;
    this.notify();
    if(prepare)return;
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  chooseReward(id:string){
    const s=this.state;
    if(s.gameState!=='playing'||!s.rewards.length||!claimReward(s,id))return false;
    if(s.sorties?.includes(s.stats.wave+1))this.updateNextWavePreview();
    s.rewards=[];
    s.pendingWaves=Math.max(0,s.pendingWaves-1);
    if(s.pendingWaves)s.rewards=rollRewards(s);
    this.lastTime=performance.now();
    this.notify();
    return true;
  }
  command(group:string|null){
    const s=this.state;
    if(s.gameState!=='playing'||s.rewards.length)return;
    s.command=s.command===group?null:group;
    s.selectedTowerId=null;s.selectedTowerType=null;s.orderError="";
    this.notify();
  }
  moveGuard(x:number,y:number){
    const s=this.state;
    if(!s.command||s.gameState!=='playing'||s.rewards.length)return;
    if(order(s,s.command,x,y)){
      s.command=null;s.orderError="";SFX.towerPlace();
      this.addFloatingText(x,y,"Rally!","#c5f7ff");
    }else s.orderError="Choose a closer rally point";
    this.notify();
  }
  heroSkill() {
    if (useHeroSkill(this.state, (enemy, damage, unit) =>
      this.dealDamage(enemy, damage, 'physical', undefined, unit.type)
    )) this.notify();
  }
  boostTower(id:string){
    const s=this.state;
    const tower=s.towers.find(t=>t.id===id);
    if(!tower||s.gameState!=="playing"||s.rewards.length||!s.waveInProgress||s.boost?.wave===s.stats.wave)return false;
    s.boost={id,wave:s.stats.wave,left:8000};
    this.addFloatingText(tower.x,tower.y,tower.spawnsUnits?"Double muster":"Double speed","#ffe58c",1);
    this.notify();
    return true;
  }
  awakenRune(col:number,row:number){
    const s=this.state, cell=col+','+row;
    if(s.gameState!=='playing'||s.trial||s.rewards.length||
      !s.powerSpots.has(cell)||s.towerCells.has(cell))return false;
    const x=(col+.5)*CELL_SIZE,y=(row+.5)*CELL_SIZE;
    if(!s.waveInProgress || s.pulse?.wave===s.stats.wave){
      this.addFloatingText(x,y,s.waveInProgress?'Rune spent':'Tap in battle to slow foes','#aeffff');
      return true;
    }
    s.pulse={x,y,wave:s.stats.wave,left:4500};
    this.addFloatingText(x,y,'Time snare','#aeffff');
    SFX.towerUpgrade();
    this.notify();
    return true;
  }

  placeWard(col:number,row:number){
    const s=this.state,wave=orderWave(s);
    if(s.trial||wave<4||s.gameState!=='playing'||s.rewards.length||s.ward?.wave===wave||!s.pathCells.has(col+','+row))return false;
    const x=(col+.5)*CELL_SIZE,y=(row+.5)*CELL_SIZE;
    s.ward={x,y,wave,left:wardLife(s.mapId,wave),triggered:false};
    this.addFloatingText(x,y,'Frost ward · '+s.ward.left/1000+'s','#abfaff',1);
    this.notify();
    return true;
  }
  prioritize(id:string|null){
    const s=this.state;
    if(s.gameState!=='playing'||s.rewards.length)return;
    s.priorityId=id!==s.priorityId&&s.enemies.some(e=>e.id===id&&e.alive&&!e.dying&&!e.reached&&!e.isTunneling)?id:null;
    this.notify();
  }
  mend(){
    const s=this.state;
    if(s.unlockedRank<2||s.gameState!=='playing'||s.rewards.length||s.healWave===orderWave(s)||!s.alliedUnits.some(u=>u.id==='captain'&&u.alive))return;
    for(const u of s.alliedUnits)if(u.alive&&u.hp<u.maxHp){
      this.addFloatingText(u.x,u.y,'+'+Math.min(60,Math.ceil(u.maxHp-u.hp)),'#84ffbd',1);
      u.hp=Math.min(u.hp+60,u.maxHp);
      s.healWave=orderWave(s);
    }
    this.notify();
  }
  repair(){
    const s=this.state,cap=DIFFICULTY_MULTIPLIERS[s.difficulty].lives;
    if(s.trial||s.stats.gold<100||s.stats.lives>=cap||s.repairWave===orderWave(s)||s.gameState!=='playing'||s.rewards.length)return;
    s.stats.gold-=100;s.stats.lives=Math.min(cap,s.stats.lives+3);s.repairWave=orderWave(s);
    SFX.towerUpgrade();this.notify();
  }
  private breachGate(enemy:Enemy){
    const s=this.state;
    enemy.reached=true;enemy.alive=false;
    const name=enemy.type==="splitterBoss"&&!enemy.isBoss?"Hydra head":bossInfo(enemy.type)?.name??ENEMY_DEFINITIONS[enemy.type].name;
    // Wounding a boss protects the gate even if the final hit falls short.
    const impact=gateImpact(enemy);
    const damage=Math.min(s.stats.lives,impact);
    s.stats.lives-=damage;
    s.waveLosses[name]=(s.waveLosses[name]??0)+damage;
    s.losses[name]=(s.losses[name]??0)+damage;
    s.breach={name,damage:damage+(s.breach?.name===name?s.breach.damage:0),left:3200};
    this.triggerScreenShake(8,400);
    SFX.enemyReachEnd();
    this.addFloatingText(enemy.x,enemy.y,"−"+damage+" lives","#ffac82",1.35);
    if(!s.stats.lives){s.gameState="defeat";SFX.defeat()}
  }
  private updateCharge(dt:number){
    const s=this.state;
    if(s.boost&&s.boost.wave!==orderWave(s))s.boost=null;
    if(s.boost)s.boost.left=Math.max(0,s.boost.left-dt);
    s.fireMs=Math.max(0,s.fireMs-dt);
    s.exposedMs=Math.max(0,s.exposedMs-dt);
    if(this.sprint && (this.sprint.left-=dt)<=0)this.sprint=null;
    const boss=s.enemies.find(e=>e.isBoss&&e.alive&&!e.dying&&!e.reached);
    if(!boss){s.siegeCast=null;return}
    if(s.siegeCast?.id!==boss.id)s.siegeCast=null;
    if(s.siegeCast){
      s.siegeCast.left-=dt;
      if(s.siegeCast.left<=0){
        const threat=siegeThreat(boss.type);
        s.siegeCast=null;
        switch(threat.kind){
          case "fire": s.fireMs=3000;break;
          case "pack":
            s.spawnQueue.unshift(...[0,380,760].map(delay=>({type:"werewolf" as const,delay,timer:0})));
            break;
          case "heal":
            boss.hp=Math.min(boss.maxHp,boss.hp+Math.round(.15*boss.maxHp));
            s.bossHp=boss.hp;
            break;
          case "quake":
            for(const u of s.alliedUnits)if(u.alive)u.hp=Math.max(1,u.hp-Math.ceil(u.maxHp*.4));
            this.triggerScreenShake(7,380);
            break;
          default:this.sprint={id:boss.id,left:2700};
        }
        this.addFloatingText(boss.x,boss.y,threat.warning.split(" · ")[0],"#ffaf55",1.3);
      }
    }else if(!boss.frozen && !this.charged.has(boss.id) && (boss.bossTime??0)>2100){
      this.charged.add(boss.id);s.siegeCast={id:boss.id,total:3600,left:3600};
    }
  }
  pauseGame() {
    if(this.state.rewards.length)return;
    if (this.state.gameState === 'playing') {
      this.state.gameState = 'paused';
      cancelAnimationFrame(this.animFrameId);
      this.notify();
    } else if (this.state.gameState === 'paused') {
      this.state.gameState = 'playing';
      this.lastTime = performance.now();
      this.loop(this.lastTime);
      this.notify();
    }
  }

  stopGame() {
    cancelAnimationFrame(this.animFrameId);
    this.state.gameState = 'menu';
    this.notify();
  }

  private loop(timestamp: number) {
    const rawDt = Math.min(timestamp - this.lastTime, 50);
    const arrival=this.state.arrivalId;
    const entering=arrival&&this.state.enemies.some(e=>e.id===arrival&&!e.dying&&!e.frozen&&(e.bossTime??0)<1850);
    const speed=this.state.siegeCast||entering?1:this.state.speedMultiplier || 1;
    const dt=rawDt*speed;
    this.lastTime = timestamp;
    if (this.state.gameState === 'playing') {
      if(this.state.rewards.length){
        this.animFrameId=requestAnimationFrame(t=>this.loop(t));return;
      }
      if(this.state.breach && (this.state.breach.left-=rawDt)<=0)this.state.breach=null;
      this.update(dt);
      if(this.state.priorityId&&!this.state.enemies.some(e=>e.id===this.state.priorityId&&e.alive&&!e.dying&&!e.reached))this.state.priorityId=null;
      if (this.renderCallback) this.renderCallback(this.state,dt/this.state.speedMultiplier);
      // The canvas redraws every frame via renderCallback; React UI (HUD/shop)
      // only needs periodic updates — notifying at 60fps re-renders the whole tree.
      this.uiNotifyTimer -= rawDt;
      if (this.uiNotifyTimer <= 0 || this.state.gameState !== 'playing') {
        this.uiNotifyTimer = 120;
        this.notify();
      }
    }
    if (this.state.gameState === 'playing') {
      this.animFrameId = requestAnimationFrame((t) => this.loop(t));
    }
  }

  private update(dt: number) {
    this.updateWave(dt);
    if(this.state.rewards.length||this.state.gameState!=='playing')return;
    this.updateCharge(dt);
    const pulse=this.state.pulse;
    if(pulse) pulse.left=Math.max(0,pulse.left-dt);
    const ward=this.state.ward;
    if(ward&&ward.wave!==orderWave(this.state))this.state.ward=null;
    else if(ward?.triggered)ward.left=Math.max(0,ward.left-dt);
    this.updateEnemies(dt);
    this.updateTowers(dt);
    this.updateProjectiles(dt);
    updateGuards(this.state,dt,(enemy,damage,unit)=>this.dealDamage(enemy,Math.round(damage*(1+.25*(this.state.boons.guard??0))),'physical',undefined,unit.type));
    this.updateAbilities(dt);
    this.updateFloatingTexts(dt);
    this.updateParticles(dt);
    this.updateScreenShake(dt);
    this.updateWaveAnnouncement(dt);
    this.cleanupDead();
  }

  private getWaveConfigFor(waveNumber: number) {
    if(this.state.trial)return {waveNumber:1,enemies:[],reward:0,isBoss:true,bossType:this.state.trial};
    return campaignWave(this.state,waveNumber) || this.generateEndlessWave(waveNumber);
  }

  private isBossWave(waveNumber: number) {
    return this.getWaveConfigFor(waveNumber).isBoss;
  }

  private createWaveSpawnQueue(
    config: {
      enemies: Array<{ type: EnemyType; count: number; delay: number }>;
      isBoss?: boolean;
      bossType?: EnemyType;
    },
    includeBossLeader: boolean
  ) {
    const queue: Array<{ type: EnemyType; delay: number; timer: number }> = [];

    // Reserve one configured leader for the final spawn. Other bosses stay in their groups.
    let reserved = false;
    for (const group of config.enemies) {
      const reserve = includeBossLeader && !reserved && group.type === config.bossType && group.count > 0;
      if (reserve) reserved = true;
      for (let i = 0; i < group.count - Number(reserve); i++) {
        queue.push({
          type: group.type,
          delay: group.delay,
          timer: i === 0 && queue.length === 0 ? 0 : group.delay,
        });
      }
    }

    if (includeBossLeader && config.bossType) {
      queue.push({ type: config.bossType, delay: 3500, timer: 3500 });
    }

    if (queue.length > 0) queue[0].timer = 0;
    return queue;
  }

  private getBossStats(type: EnemyType) {
    const def = ENEMY_DEFINITIONS[type];
    const wave = this.state.trial ? WAVE_CONFIGS.find(w=>w.bossType===type)!.waveNumber : this.state.stats.wave;
    const waveScale = 1 + (wave - 1) * 0.18;
    return {
      hp: Math.round(def.hp * waveScale * 2.75),
      damage: Math.max(def.damage, Math.round(def.damage * (1.15 + wave * 0.015))),
      reward: Math.round(def.reward * 1.35),
      size: Math.round(def.size * 1.08),
    };
  }

  private showAnnouncement(text: string, duration: number) {
    this.state.waveAnnouncement = { text, timer: duration, maxTimer: duration };
  }

  // ============================================================
  // WAVE MANAGEMENT
  // ============================================================

  private updateWave(dt: number) {
    const s = this.state;

    // Process spawn queue
    if (s.spawnQueue.length > 0) {
      s.spawnQueue[0].timer -= dt;
      if (s.spawnQueue[0].timer <= 0) {
        const item = s.spawnQueue.shift()!;
        this.spawnEnemy(item.type);
        if (s.spawnQueue.length > 0) {
          s.spawnQueue[0].timer = s.spawnQueue[0].delay;
        }
      }
    }

    // Check if wave is done
    if (s.waveInProgress && s.spawnQueue.length === 0 && s.enemies.length === 0) {
      s.waveInProgress = false;
      s.bossActive = false;
      const cleared=s.stats.wave-s.stats.wavesSurvived;
      s.stats.wavesSurvived = s.stats.wave;

      if(s.trial){s.gameState='victory';SFX.victory();return;}
      // Works for both scripted and endless waves
      const waveConfig = this.getWaveConfigFor(s.stats.wave);
      if (waveConfig) {
        const interest = waveInterest(s.stats.gold);
        let totalReward=interest;
        for(let i=0;i<cleared;i++)totalReward+=clearBonus(this.getWaveConfigFor(s.stats.wave-i).reward);
        const multiplier = s.goldRushActive ? 2 : 1;
        const goldGain = totalReward * multiplier;
        s.stats.gold += goldGain;
        s.stats.goldEarned += goldGain;
        if (interest > 0) this.addFloatingText(540, 80, `+${interest * multiplier}g interest`, '#F4C842');
        this.addFloatingText(540, 50, `+${(totalReward-interest) * multiplier}g Wave Bonus`, '#FFD700', 1.4);
        SFX.waveComplete();
      }

      settleCharter(s);
      // Check victory
      if (s.stats.wave >= WAVE_CONFIGS.length && !s.endlessMode) {
        s.gameState = 'victory';
        SFX.victory();
        return;
      }

      s.waveCountdown = this.isBossWave(s.stats.wave + 1) ? 5500 : 3500;
      if (this.isBossWave(s.stats.wave + 1)) {
        this.showAnnouncement(`WARNING - BOSS APPROACHING`, 2200);
      }
      this.updateNextWavePreview();
      s.command=null;s.selectedTowerId=null;s.selectedTowerType=null;
      s.pendingWaves=cleared;
      s.rewards=rollRewards(s);
      this.uiNotifyTimer=0;
      return;
    }

    // Countdown to next wave
    if (!s.waveInProgress) {
      if(s.lastStand && s.stats.wave===18)return;
      s.waveCountdown -= dt;
      if (s.waveCountdown <= 0) {
        this.startNextWave();
      }
    }
  }

  startNextWave() {
    const s = this.state;
    if (s.gameState!=='playing' || s.waveInProgress || s.rewards.length) return;
    if (!s.endlessMode && s.stats.wave >= WAVE_CONFIGS.length) return;

    s.waveLosses={};
    s.stats.wave++;
    watchIncome(s);
    delete s.pulse;
    s.waveInProgress = true;
    s.waveCountdown = 0;

    // Wave announcement banner
    const isBossWave = this.isBossWave(s.stats.wave);
    const siege: Record<number, string> = {
      1: "Wave 1 · Hold the King’s Road",
      5: "Wave 5 · Calderon has found the pass",
      10: "Wave 10 · The outer watch has fallen",
      16: "Wave 16 · The palace bells call for aid",
      22: "Wave 22 · The serpent guards the dark lord",
      23: "Wave 23 · Calderon stands at the gates"
    };
    const announcementText = (!s.trial && siege[s.stats.wave]) || (isBossWave
      ? `BOSS WAVE ${s.stats.wave}!`
      : `Wave ${s.stats.wave} Incoming!`);
    this.showAnnouncement(announcementText, isBossWave ? 3000 : 2200);
    SFX.waveStart();

    const config = this.getWaveConfigFor(s.stats.wave);
    s.spawnQueue = this.createWaveSpawnQueue(config, Boolean(config.isBoss && config.bossType));

    if (config.isBoss && config.bossType) {
      const bossStats = this.getBossStats(config.bossType);
      s.bossMaxHp = bossStats.hp;
      s.bossHp = bossStats.hp;
      s.bossActive = true;
    } else {
      s.bossMaxHp = 0;
      s.bossHp = 0;
      s.bossActive = false;
    }

    this.updateNextWavePreview();
  }

  /** Stack the next wave on top of the current one (enemies added to existing spawn queue). */
  sendNextWaveDuringWave() {
    const s = this.state;
    if(!this.canSendNextWave())return;
    // Must be actively playing with a wave in progress
    if (s.gameState !== 'playing' || !s.waveInProgress) return;

    s.stats.wave++;
    watchIncome(s);
    const config = this.getWaveConfigFor(s.stats.wave);

    const incomingQueue = this.createWaveSpawnQueue(
      config,
      Boolean(config.isBoss && config.bossType)
    );
    for (const item of incomingQueue) {
      s.spawnQueue.push({ ...item, timer: item.delay });
    }

    if (config.isBoss && config.bossType) {
      const bossStats = this.getBossStats(config.bossType);
      s.bossMaxHp = bossStats.hp;
      s.bossHp = bossStats.hp;
      s.bossActive = true;
      this.showAnnouncement(`BOSS WAVE ${s.stats.wave}!`, 2800);
    }

    // Early send bonus: +10% of wave reward
    const waveReward = clearBonus(config.reward);
    const earlyBonus = Math.round(waveReward * 0.1);
    if (earlyBonus > 0) {
      s.stats.gold += earlyBonus;
      s.stats.goldEarned += earlyBonus;
      this.addFloatingText(540, 120, `+${earlyBonus}g Rush Bonus!`, '#22c55e', 1.2);
    }

    this.updateNextWavePreview();
    this.notify();
  }

  /** Check if there are more waves available to stack */
  canSendNextWave(): boolean {
    const s = this.state;
    if (s.gameState !== 'playing' || !s.waveInProgress) return false;
    if(s.trial)return false;
    // In endless mode, always allow
    if (s.endlessMode) return true;
    // Otherwise, check if there are waves left
    return s.stats.wave < WAVE_CONFIGS.length;
  }

  private generateEndlessWave(waveNum: number): { waveNumber: number; enemies: Array<{ type: EnemyType; count: number; delay: number }>; reward: number; isBoss: boolean; bossType?: EnemyType } {
    const endlessWave = waveNum - WAVE_CONFIGS.length; // How many waves past the end
    const scale = 1 + endlessWave * 0.18;
    const allTypes: EnemyType[] = ['goblin', 'imp', 'skeleton', 'werewolf', 'orc', 'golem', 'troll', 'banshee', 'darkKnight', 'armored', 'healer', 'tunneler', 'flyer', 'firebug', 'leafbug', 'scorpion', 'magmaCrab'];
    const bossTypes: EnemyType[] = ['dragon', 'splitterBoss'];

    // Seeded pseudo-random based on wave number for variety
    const seed = (n: number) => {
      const x = Math.sin(n * 9973.1 + 0.1) * 10000;
      return x - Math.floor(x);
    };

    // Pick 2-5 random enemy types based on wave
    const numGroups = 2 + Math.floor(seed(waveNum * 3) * Math.min(4, 1 + endlessWave * 0.3));
    const enemies: Array<{ type: EnemyType; count: number; delay: number }> = [];
    const usedTypes = new Set<EnemyType>();

    for (let g = 0; g < numGroups; g++) {
      let type: EnemyType;
      let attempts = 0;
      do {
        const idx = Math.floor(seed(waveNum * 7 + g * 13 + attempts * 31) * allTypes.length);
        type = allTypes[idx];
        attempts++;
      } while (usedTypes.has(type) && attempts < 20);
      usedTypes.add(type);

      // Scale count based on enemy "weight" — more for weak enemies, fewer for strong
      const weight = { goblin: 0.3, imp: 0.4, skeleton: 0.5, werewolf: 0.7, orc: 0.8, golem: 1.2, troll: 1.3, banshee: 0.9, darkKnight: 1.0, armored: 1.1, healer: 1.5, tunneler: 0.8, flyer: 0.9, firebug: 0.35, leafbug: 0.25, scorpion: 0.7, magmaCrab: 1.2 };
      const w = weight[type as keyof typeof weight] || 1.0;
      const baseCount = Math.max(2, Math.round((6 / w) * scale));
      const count = baseCount + Math.floor(seed(waveNum * 11 + g * 17) * 3);
      const delay = Math.max(300, Math.round(1000 / (1 + endlessWave * 0.05)));

      enemies.push({ type, count, delay });
    }

    // Boss every 3 waves in endless, with increasing frequency
    const isBoss = endlessWave % 3 === 0 || (endlessWave > 10 && endlessWave % 2 === 0);
    const bossType = bossTypes[Math.floor(seed(waveNum * 23) * bossTypes.length)];

    return {
      waveNumber: waveNum,
      enemies,
      reward: Math.round(300 * scale + endlessWave * 20),
      isBoss,
      bossType: isBoss ? bossType : undefined,
    };
  }

  private updateNextWavePreview() {
    const s = this.state;
    if(s.trial){s.nextWavePreview=s.waveInProgress?[]:[{type:s.trial,count:1}];return;}
    const nextWaveIdx = s.stats.wave; // 0-indexed for next wave
    if (nextWaveIdx < WAVE_CONFIGS.length) {
      const config = this.getWaveConfigFor(nextWaveIdx + 1);
      s.nextWavePreview = formationPreview(config);
    } else if (s.endlessMode) {
      // Generate preview for endless wave
      const endlessConfig = this.generateEndlessWave(nextWaveIdx + 1);
      const preview = endlessConfig.enemies.map(e => ({ type: e.type, count: e.count }));
      if (endlessConfig.isBoss && endlessConfig.bossType) {
        preview.push({ type: endlessConfig.bossType, count: 1 });
      }
      s.nextWavePreview = preview;
    } else {
      s.nextWavePreview = [];
    }
  }

  // ============================================================
  // ENEMY MANAGEMENT
  // ============================================================

  static previewBoss(type:BossType) {
    const engine=new GameEngine(()=>{});
    engine.state.stats.wave=WAVE_CONFIGS.find(w=>w.bossType===type)?.waveNumber??1;
    engine.spawnEnemy(type);
    const boss=engine.state.enemies[0];
    boss.x=boss.y=0;
    boss.moveAngle=Math.PI/2;
    return engine.state;
  }

  private spawnEnemy(type: EnemyType) {
    const def = ENEMY_DEFINITIONS[type];
    const [startCol, startRow] = this.state.waypoints[0];
    const diffMult = DIFFICULTY_MULTIPLIERS[this.state.difficulty];
    const scaleFactor = (1 + (this.state.stats.wave - 1) * 0.08) * diffMult.hp;
    const speedScale = diffMult.speed;

    const bossStats = def.isBoss ? this.getBossStats(type) : null;

    const enemy: Enemy = {
      id: nanoid(),
      type,
      x: startCol * CELL_SIZE + CELL_SIZE / 2,
      y: startRow * CELL_SIZE + CELL_SIZE / 2,
      hp: bossStats ? bossStats.hp : Math.round(def.hp * scaleFactor),
      maxHp: bossStats ? bossStats.hp : Math.round(def.hp * scaleFactor),
      speed: def.speed * speedScale,
      baseSpeed: def.speed * speedScale,
      reward: bossStats ? bossStats.reward : def.reward,
      damage: bossStats ? bossStats.damage : def.damage,
      pathIndex: 0,
      progress: 0,
      frozen: false,
      frozenTimer: 0,
      slowFactor: 1,
      slowTimer: 0,
      poisonTimer: 0,
      poisonDamage: 0,
      burnTimer: 0,
      burnDamage: 0,
      hitFlash: 0,
      alive: true,
      reached: false,
      size: bossStats ? bossStats.size : def.size,
      color: def.color,
      emoji: def.emoji,
      animFrame: 0,
      animTimer: 0,
      facingLeft: false,
      walkCycle: Math.random(),
      moveAngle: 0,
      isFlying: def.isFlying || false,
      isArmored: def.isArmored || false,
      isTunneling: false,
      tunnelTimer: type === 'tunneler' ? 3500 : 0, // walk a while before first burrow
      isHealer: def.isHealer || false,
      isBoss: def.isBoss || false,
      dying: false,
      dyingTimer: 0,
      splitCount: def.splitCount,
    };
    this.state.enemies.push(enemy);
    if(enemy.isBoss && this.state.gameState==='playing'){
      // Give the leading boss a readable entry at fast-forward speeds.
      if(!this.state.enemies.some(e=>e!==enemy&&e.isBoss&&!e.dying&&e.alive)){
        this.state.arrivalId=enemy.id;
        SFX.arrival();
      }
      const info=bossInfo(type);
      if(info)this.showAnnouncement(info.name+'  ·  '+info.title,2100);
    }
  }

  private updateEnemies(dt: number) {
    const s = this.state;
    for (const enemy of s.enemies) {
      if (!enemy.alive || enemy.reached) continue;

      // Death animation
      if (enemy.dying) {
        // Retain the rig's normalized 300-unit death curve. Let the last
        // boss finish collapsing before a reward or victory covers the road.
        const finale=enemy.isBoss&&!s.spawnQueue.length&&!s.enemies.some(e=>e.alive&&!e.dying&&!e.reached);
        enemy.dyingTimer -= finale ? dt/(4*s.speedMultiplier) : dt;
        if (enemy.dyingTimer <= 0) {
          // Clear both flags so cleanupDead() actually removes the corpse —
          // leaving dying=true kept dead enemies in the array forever, which
          // blocked wave completion after the first kill.
          enemy.alive = false;
          enemy.dying = false;
        }
        continue;
      }

      // Hit flash decay
      if (enemy.hitFlash > 0) enemy.hitFlash -= dt;

      // Poison tick
      if (enemy.poisonTimer > 0) {
        enemy.poisonTimer -= dt;
        const poisonTick = (enemy.poisonDamage * dt) / 1000;
        enemy.hp -= poisonTick;
        if (enemy.hp <= 0) {
          this.killEnemy(enemy, 'poison');
          continue;
        }
      }

      // Burn tick
      if (enemy.burnTimer > 0) {
        enemy.burnTimer -= dt;
        enemy.hp -= (enemy.burnDamage * dt) / 1000;
        // occasional ember particles so burning is visible
        if (Math.random() < dt / 220) {
          this.state.particles.push({
            id: nanoid(),
            x: enemy.x + (Math.random() - 0.5) * enemy.size,
            y: enemy.y - enemy.size * 0.4,
            vx: (Math.random() - 0.5) * 30,
            vy: -50 - Math.random() * 40,
            color: Math.random() < 0.5 ? '#FF7043' : '#FFB300',
            size: 2 + Math.random() * 3,
            life: 450, maxLife: 450, opacity: 1,
          });
        }
        if (enemy.hp <= 0) {
          this.killEnemy(enemy, 'burn');
          continue;
        }
      }

      if(enemy.type==='bossSerpent' && !enemy.molted && enemy.hp<=enemy.maxHp*.5){
        enemy.molted=true;
        enemy.poisonTimer=enemy.burnTimer=enemy.slowTimer=0;
        enemy.slowFactor=1;
        if(!enemy.frozen)enemy.speed=enemy.baseSpeed;
        this.addFloatingText(enemy.x,enemy.y-28,'Shadow molt','#de94ff',1.4);
        this.spawnDeathParticles(enemy.x,enemy.y,'#cc60ff');
      }
      // Freeze/slow timers
      if (enemy.frozenTimer > 0) {
        enemy.frozenTimer -= dt;
        if (enemy.frozenTimer <= 0) {
          enemy.frozen = false;
          enemy.frozenTimer = 0;
          enemy.speed = enemy.baseSpeed;
        }
      }
      if (enemy.slowTimer > 0) {
        enemy.slowTimer -= dt;
        if (enemy.slowTimer <= 0) {
          enemy.slowFactor = 1;
          enemy.slowTimer = 0;
          enemy.speed = enemy.baseSpeed;
        }
      }
      if (enemy.frozen) continue;

      if(enemy.isBoss)enemy.bossTime=(enemy.bossTime??0)+dt;
      // Tunneler: periodically burrow
      if (enemy.type === 'tunneler') {
        enemy.tunnelTimer -= dt;
        if (enemy.tunnelTimer <= 0) {
          enemy.isTunneling = !enemy.isTunneling;
          enemy.tunnelTimer = enemy.isTunneling ? 2000 : 4000;
        }
      }

      // Healer: heal nearby enemies
      if (enemy.isHealer) {
        enemy.animTimer -= dt;
        if (enemy.animTimer <= 0) {
          enemy.animTimer = 1500;
          for (const other of s.enemies) {
            if (other.id === enemy.id || !other.alive || other.dying) continue;
            const dx = other.x - enemy.x;
            const dy = other.y - enemy.y;
            if (Math.sqrt(dx * dx + dy * dy) < 120) {
              const heal = Math.round(other.maxHp * 0.05);
              other.hp = Math.min(other.maxHp, other.hp + heal);
              this.addFloatingText(other.x, other.y - 20, `+${heal}`, '#66BB6A');
            }
          }
        }
      }

      // Movement
      const waypoints = s.waypoints;

      const nextWP = waypoints[enemy.pathIndex + 1];
      if (!nextWP) {this.breachGate(enemy);if(!s.stats.lives)return;continue;}
      if(blocked(s,enemy))continue;
      const targetX = nextWP[0] * CELL_SIZE + CELL_SIZE / 2;
      const targetY = nextWP[1] * CELL_SIZE + CELL_SIZE / 2;
      const dx = targetX - enemy.x;
      const dy = targetY - enemy.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const stride = enemy.isBoss && bossPhase(enemy)==='Ghost stride'
        ? enemy.baseSpeed : enemy.speed * enemy.slowFactor;
      const pace=s.siegeCast?.id===enemy.id?.25:this.sprint?.id===enemy.id?1.9:1;
      const ward=s.ward;
      const chilled=ward&&ward.left>0&&!enemy.isFlying&&!enemy.isTunneling&&enemy.type!=='banshee'&&
        !(enemy.isBoss&&bossPhase(enemy)==='Ghost stride')&&Math.hypot(enemy.x-ward.x,enemy.y-ward.y)<CELL_SIZE*1.45;
      if(chilled)ward.triggered=true;
      const pulse=this.state.pulse;
      const snared=pulse && pulse.left>0 && !enemy.isTunneling && enemy.type!=='banshee' &&
        !(enemy.isBoss&&bossPhase(enemy)==='Ghost stride') &&
        Math.hypot(enemy.x-pulse.x,enemy.y-pulse.y)<=CELL_SIZE*3;
      const slow=chilled ? (enemy.isBoss ? .75 : .4) : snared ? (enemy.isBoss ? .8 : .5) : 1;
      const moveSpeed = stride * slow * pace * (enemy.isBoss?bossPace(enemy):1) * CELL_SIZE * (dt / 1000);

      if (dist <= moveSpeed) {
        enemy.x = targetX;
        enemy.y = targetY;
        enemy.pathIndex++;
        if (enemy.pathIndex >= waypoints.length - 1) {
          this.breachGate(enemy);
          if(!s.stats.lives)return;
        }
      } else {
        enemy.x += (dx / dist) * moveSpeed;
        enemy.y += (dy / dist) * moveSpeed;
        enemy.walkCycle = (enemy.walkCycle + (dt / 1000) * enemy.speed * 3) % 1;
        enemy.facingLeft = dx < 0;
        enemy.moveAngle = Math.atan2(dy, dx); // Store movement direction
        // Track progress within segment so first/last targeting breaks ties correctly
        enemy.progress = 1 - dist / (CELL_SIZE * 20);
      }
    }
  }

  private killEnemy(enemy: Enemy, source?: string) {
    if (enemy.dying || !enemy.alive) return;
    enemy.dying = true;
    enemy.dyingTimer = 300;
    enemy.hp = 0;

    const boons=this.state.boons;
    if(boons.harvest && (enemy.frozen || enemy.slowTimer>0 || enemy.poisonTimer>0)){
      for(const spell of this.state.abilities) spell.currentCooldown=Math.max(0,spell.currentCooldown-900);
      this.addFloatingText(enemy.x,enemy.y-43,'-0.9s','#99eeff');
    }
    const coins = this.state.trial ? enemy.reward : bounty(enemy.reward, enemy.isBoss);
    const goldGain = this.state.goldRushActive ? coins * 2 + (boons.bounty ? 4 : 0) : coins;
    this.state.stats.gold += goldGain;
    this.state.stats.goldEarned += goldGain;
    this.state.stats.enemiesKilled++;
    this.state.stats.score += enemy.reward * 10;

    if (source && this.state.stats.towerKills[source] !== undefined) {
      this.state.stats.towerKills[source]++;
    }

    if (enemy.isBoss) {
      this.state.stats.bossesKilled++;
      (this.state.trophies ??= []).push(bossInfo(enemy.type)?.name ?? ENEMY_DEFINITIONS[enemy.type].name);
      this.triggerScreenShake(10, 500);
      SFX.bossDie();
    } else {
      const now = performance.now();
      if (now - this.lastDeathSfxAt > 90) {
        this.lastDeathSfxAt = now;
        SFX.enemyDie();
      }
    }

    this.addFloatingText(enemy.x, enemy.y - 20, `+${goldGain}g`, '#F4C842');
    this.spawnDeathParticles(enemy.x, enemy.y, enemy.color);

    // Splitter boss: spawn two smaller enemies (immediate — pause/speed safe)
    if (enemy.type === 'splitterBoss' && (enemy.splitCount || 0) > 0) {
      this.showAnnouncement("Viridia split · Stop both heads!",1800);
      for (let i = 0; i < 2; i++) {
        const mini: Enemy = {
          id: nanoid(),
          type: 'splitterBoss', splitCount: 0,
          x: enemy.x + (i === 0 ? -20 : 20),
          y: enemy.y + (i === 0 ? -8 : 8),
          hp: Math.round(enemy.maxHp * 0.35),
          maxHp: Math.round(enemy.maxHp * 0.35),
          speed: enemy.baseSpeed * 1.3,
          baseSpeed: enemy.baseSpeed * 1.3,
          reward: Math.round(enemy.reward * 0.3),
          damage: Math.round(enemy.damage * 0.5),
          pathIndex: enemy.pathIndex,
          progress: 0,
          frozen: false, frozenTimer: 0,
          slowFactor: 1, slowTimer: 0,
          poisonTimer: 0, poisonDamage: 0,
          burnTimer: 0, burnDamage: 0, hitFlash: 0,
          alive: true, reached: false,
          size: Math.round(enemy.size * 0.65),
          color: '#FF7043',
          emoji: '🐲',
          animFrame: 0, animTimer: 0,
          facingLeft: enemy.facingLeft,
          walkCycle: Math.random(),
          moveAngle: enemy.moveAngle,
          isFlying: false, isArmored: false,
          isTunneling: false, tunnelTimer: 0,
          isHealer: false, isBoss: false,
          dying: false, dyingTimer: 0,
        };
        this.state.enemies.push(mini);
      }
    }

    // Necromancer: raise skeleton ally (any crypt with spare capacity)
    if (Math.random() < 0.3) {
      for (const necroTower of this.state.towers) {
        if (necroTower.type !== 'necromancer') continue;
        const maxSkeletons = (necroTower.maxUnits || 4) + (necroTower.specialization === 'soulharvest' ? 3 : 0);
        const existingSkeletons = this.state.alliedUnits.filter(u => u.towerId === necroTower.id && u.alive);
        if (existingSkeletons.length < maxSkeletons) {
          this.spawnAlliedUnit(necroTower, 'skeleton', enemy.x, enemy.y);
          break;
        }
      }
    }
  }

  // ============================================================
  // TOWER MANAGEMENT
  // ============================================================

  private updateTowers(dt: number) {
    const {boost,fireMs}=this.state;
    for (const tower of this.state.towers) {
      const boosted=boost?.id===tower.id&&boost.left>0;
      if(fireMs>0&&!boosted)continue;
      const elapsed=boosted?dt*2:dt;
      // Attack animation decay
      if (tower.attackAnim > 0) {
        tower.attackAnim = Math.max(0, tower.attackAnim - dt / 150);
      }

      // Unit-spawning towers
      if (tower.spawnsUnits && tower.spawnCooldown) {
        tower.spawnTimer = (tower.spawnTimer || 0) - elapsed;
        if (tower.spawnTimer <= 0) {
          tower.spawnTimer = tower.spawnCooldown;
          const existing = this.state.alliedUnits.filter(u => u.towerId === tower.id && u.alive);
          if (existing.length < (tower.maxUnits || 1)) {
            this.spawnAlliedUnit(tower, tower.unitType || 'soldier');
          }
        }
        if (tower.type !== 'necromancer') continue;
      }

      tower.fireCooldown -= elapsed;
      if (tower.fireCooldown > 0) continue;

      const target = this.findTarget(tower);
      if (!target) { tower.target = null; continue; }

      tower.target = target.id;
      tower.fireCooldown = 1000 / (tower.fireRate * (1 + tower.powerBonus * 0.2));
      tower.attackAnim = 1;
      tower.attackAnimTimer = 150;
      this.fireProjectile(tower, target);
    }
  }

  private findTarget(tower: Tower): Enemy | null {
    const rangePixels = tower.range * CELL_SIZE * (1 + tower.powerBonus * 0.15);
    const isAirCapable = TOWER_DEFINITIONS[tower.type]?.isAirCapable || false;
    const candidates: Enemy[] = [];

    for (const enemy of this.state.enemies) {
      if (!enemy.alive || enemy.reached || enemy.dying) continue;
      if (enemy.isTunneling) continue;
      if (enemy.isFlying && !isAirCapable) continue;

      const dx = enemy.x - tower.x;
      const dy = enemy.y - tower.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= rangePixels) {
        if(enemy.id===this.state.priorityId)return enemy;
        candidates.push(enemy);
      }
    }

    if (candidates.length === 0) return null;

    const mode = tower.targetingMode;
    if (mode === 'first') {
      return candidates.reduce((a, b) => (a.pathIndex + a.progress > b.pathIndex + b.progress ? a : b));
    } else if (mode === 'last') {
      return candidates.reduce((a, b) => (a.pathIndex + a.progress < b.pathIndex + b.progress ? a : b));
    } else if (mode === 'strongest') {
      return candidates.reduce((a, b) => (a.hp > b.hp ? a : b));
    } else if (mode === 'weakest') {
      return candidates.reduce((a, b) => (a.hp < b.hp ? a : b));
    } else { // fastest
      return candidates.reduce((a, b) => (a.speed > b.speed ? a : b));
    }
  }

  private fireProjectile(tower: Tower, target: Enemy) {
    const def = TOWER_DEFINITIONS[tower.type];
    const spec = tower.specEffects;
    const dmgBonus = 1 + tower.powerBonus * 0.25;
    const baseChains = def.specialEffect === 'chain' ? (tower.type === 'tesla' ? 5 : 3) : 0;
    const proj: Projectile = {
      id: nanoid(),
      type: tower.projectileType,
      x: tower.x,
      y: tower.y,
      targetId: target.id,
      targetX: target.x,
      targetY: target.y,
      speed: tower.type === 'catapult' ? 350 : tower.type === 'ballista' ? 700 : 500,
      damage: Math.round(tower.damage * dmgBonus),
      color: tower.color,
      size: tower.type === 'catapult' ? 18 : tower.type === 'cannon' ? 12 : tower.type === 'ballista' ? 10 : 8,
      towerId: tower.id,
      splashRadius: tower.splashRadius ? tower.splashRadius * CELL_SIZE : undefined,
      chainCount: baseChains > 0 ? baseChains + (spec?.chainBonus || 0) : undefined,
      slowFactor: def.specialEffect === 'slow' ? (spec?.slowFactor ?? 0.4) : undefined,
      slowDuration: def.specialEffect === 'slow' ? (spec?.slowDuration ?? 2500) : undefined,
      piercing: def.specialEffect === 'pierce',
      alive: true,
    };
    this.state.projectiles.push(proj);
    this.playShotSound(tower.type);
  }

  private playShotSound(type: TowerType) {
    const now = performance.now();
    if (now - this.lastShotSfxAt < 70) return; // avoid SFX pileup with many towers
    this.lastShotSfxAt = now;
    switch (type) {
      case 'archer': SFX.arrowShoot(); break;
      case 'mage': SFX.magicBlast(); break;
      case 'cannon': SFX.cannonFire(); break;
      case 'frost': SFX.frostShot(); break;
      case 'lightning': SFX.lightningStrike(); break;
      case 'poison': case 'necromancer': SFX.poisonSpit(); break;
      case 'ballista': SFX.ballistaFire(); break;
      case 'catapult': SFX.catapultFire(); break;
      case 'tesla': SFX.teslaZap(); break;
      default: SFX.arrowShoot();
    }
  }

  // ============================================================
  // PROJECTILE MANAGEMENT
  // ============================================================

  private updateProjectiles(dt: number) {
    for (const proj of this.state.projectiles) {
      if (!proj.alive) continue;

      const target = this.state.enemies.find(e => e.id === proj.targetId);
      if (target && target.alive && !target.dying) {
        proj.targetX = target.x;
        proj.targetY = target.y;
      }

      const dx = proj.targetX - proj.x;
      const dy = proj.targetY - proj.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const moveSpeed = proj.speed * (dt / 1000);

      if (dist <= moveSpeed + 5) {
        this.onProjectileHit(proj);
        proj.alive = false;
      } else {
        proj.x += (dx / dist) * moveSpeed;
        proj.y += (dy / dist) * moveSpeed;
      }
    }
  }

  private onProjectileHit(proj: Projectile) {
    const tower = this.state.towers.find(t => t.id === proj.towerId);
    const towerType = tower?.type || 'archer';
    const spec = tower?.specEffects;

    // Impact VFX at hit location
    this.spawnImpactParticles(proj.targetX, proj.targetY, proj.type, proj.color);

    // Spec on-hit effects shared by every hit shape
    const applyOnHitEffects = (enemy: Enemy) => {
      if (!enemy.alive || enemy.dying) return;
      if (enemy.type === 'banshee' && (proj.type === 'poison' || proj.type === 'frost')) return;
      if (spec?.burnDps) {
        enemy.burnTimer = Math.max(enemy.burnTimer, spec.burnDuration ?? 3000);
        enemy.burnDamage = spec.burnDps;
      }
      if (spec?.freezeChance && !enemy.isBoss && Math.random() < spec.freezeChance) {
        enemy.frozen = true;
        enemy.frozenTimer = Math.max(enemy.frozenTimer, spec.freezeDuration ?? 1500);
        enemy.speed = 0;
        this.addFloatingText(enemy.x, enemy.y - 25, 'Frozen!', '#B3E5FC');
      }
      if (proj.type === 'poison') {
        enemy.poisonTimer = spec?.poisonDuration ?? 4000;
        enemy.poisonDamage = proj.damage * 0.5 * (spec?.poisonMult ?? 1);
      }
    };

    if (proj.splashRadius && proj.splashRadius > 0) {
      // Splash damage
      for (const enemy of this.state.enemies) {
        if (!enemy.alive || enemy.dying) continue;
        const dx = enemy.x - proj.targetX;
        const dy = enemy.y - proj.targetY;
        if (Math.sqrt(dx * dx + dy * dy) <= proj.splashRadius) {
          this.dealDamage(enemy, proj.damage, proj.type, tower, towerType);
          applyOnHitEffects(enemy);
        }
      }
      this.spawnExplosionParticles(proj.targetX, proj.targetY, proj.color);
    } else if (proj.chainCount && proj.chainCount > 0) {
      // Chain lightning
      const hitIds = new Set<string>([proj.targetId]);
      let lastX = proj.targetX, lastY = proj.targetY;
      const chainRange = 150;
      const chainFalloff = spec?.chainFullDamage ? 1 : 0.7;

      const primaryTarget = this.state.enemies.find(e => e.id === proj.targetId);
      if (primaryTarget && primaryTarget.alive && !primaryTarget.dying) {
        this.dealDamage(primaryTarget, proj.damage, proj.type, tower, towerType);
        applyOnHitEffects(primaryTarget);
      }

      for (let c = 0; c < proj.chainCount; c++) {
        let closest: Enemy | null = null;
        let closestDist = chainRange;
        for (const enemy of this.state.enemies) {
          if (!enemy.alive || enemy.dying || hitIds.has(enemy.id)) continue;
          const dx = enemy.x - lastX;
          const dy = enemy.y - lastY;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < closestDist) { closestDist = d; closest = enemy; }
        }
        if (!closest) break;
        hitIds.add(closest.id);
        const arc = proj.type === 'tesla' ? chainFalloff ** (c + 1) : chainFalloff;
        this.dealDamage(closest, Math.round(proj.damage * arc), proj.type, tower, towerType);
        this.spawnLightningParticles(lastX, lastY, closest.x, closest.y);
        lastX = closest.x; lastY = closest.y;
      }
    } else if (proj.piercing) {
      // Piercing bolt — hits all enemies in a line
      const dx = proj.targetX - proj.x;
      const dy = proj.targetY - proj.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const nx = dx / len, ny = dy / len;
      for (const enemy of this.state.enemies) {
        if (!enemy.alive || enemy.dying) continue;
        // Project enemy onto bolt line
        const ex = enemy.x - proj.x, ey = enemy.y - proj.y;
        const dot = ex * nx + ey * ny;
        const perpX = ex - dot * nx, perpY = ey - dot * ny;
        const perpDist = Math.sqrt(perpX * perpX + perpY * perpY);
        if (perpDist < enemy.size + 8 && dot > 0) {
          this.dealDamage(enemy, proj.damage, proj.type, tower, towerType);
          applyOnHitEffects(enemy);
        }
      }
    } else {
      // Single target
      const target = this.state.enemies.find(e => e.id === proj.targetId);
      if (target && target.alive && !target.dying) {
        this.dealDamage(target, proj.damage, proj.type, tower, towerType);
        if (target.type !== 'banshee' && proj.slowFactor && proj.slowDuration) {
          target.slowFactor = proj.slowFactor;
          target.slowTimer = proj.slowDuration;
          target.speed = target.baseSpeed * proj.slowFactor;
        }
        applyOnHitEffects(target);
      }
    }
  }

  /** Check if a tower has an active synergy with a nearby tower */
  private getSynergyMultiplier(tower: Tower | undefined, enemy: Enemy): number {
    if (!tower) return 1;
    let mult = 1;
    for (const synergy of TOWER_SYNERGIES) {
      const [t1, t2] = synergy.towers;
      // Check if this tower is one of the synergy pair
      if (tower.type !== t1 && tower.type !== t2) continue;
      const partnerType = tower.type === t1 ? t2 : t1;

      // Check for nearby partner tower
      const hasPartner = this.state.towers.some(other => {
        if (other.id === tower.id || other.type !== partnerType) return false;
        const dx = other.x - tower.x;
        const dy = other.y - tower.y;
        return Math.sqrt(dx * dx + dy * dy) <= synergy.range * CELL_SIZE;
      });

      if (!hasPartner) continue;

      // Apply synergy based on effect type
      if (synergy.effect === 'damageMult') {
        // Frost+X synergies: require enemy to be frozen/slowed
        if (synergy.towers.includes('frost' as TowerType) && tower.type !== 'frost') {
          if (enemy.frozen || enemy.slowTimer > 0) {
            mult *= synergy.value;
          }
        } else if (synergy.towers.includes('poison' as TowerType) && tower.type !== 'poison') {
          if (enemy.poisonTimer > 0) {
            mult *= synergy.value;
          }
        } else {
          mult *= synergy.value;
        }
      }
    }
    return mult;
  }

  private dealDamage(enemy: Enemy, damage: number, projType: string, sourceTower: Tower | undefined, attribution: string) {
    if (!enemy.alive || enemy.dying) return;
    // Banshee immune to frost/poison
    if (enemy.type === 'banshee' && (projType === 'frost' || projType === 'poison')) {
      if (Math.random() < 0.35) this.addFloatingText(enemy.x, enemy.y - 20, 'Immune!', '#CE93D8');
      return;
    }
    const boons=this.state.boons;
    const cold=enemy.frozen || enemy.slowTimer>0;
    if(boons.thunder && cold && projType==='lightning')damage*=2;
    if(boons.execution && sourceTower?.specialization && enemy.hp<=enemy.maxHp*.35)damage*=2;
    if(boons.oath && this.state.stats.lives<=10 && sourceTower)damage*=1.35;
    if(boons.brand && sourceTower && PHYSICAL_PROJECTILES.includes(projType)){
      enemy.burnTimer=Math.max(enemy.burnTimer,2000);
      enemy.burnDamage=Math.max(enemy.burnDamage,damage*.25);
    }
    if(boons.mark && !sourceTower && projType==='physical')enemy.marked=true;
    if(boons.mark && sourceTower && enemy.marked)damage*=1.35;
    // Armored: heavy physical resistance (not full immunity)
    if (enemy.isArmored && PHYSICAL_PROJECTILES.includes(projType)) {
      damage *= boons.sunder && cold ? 1 : 1 - ARMOR_PHYSICAL_RESIST;
    }

    if(enemy.isBoss)damage*=bossDamage(enemy,PHYSICAL_PROJECTILES.includes(projType));
    if(this.state.exposedId===enemy.id&&this.state.exposedMs>0)damage*=1.55;
    // Apply tower synergy bonus from the actual firing tower
    const synergyMult = this.getSynergyMultiplier(sourceTower, enemy);
    damage *= synergyMult;

    // Critical hit roll (specializations)
    const spec = sourceTower?.specEffects;
    let isCrit = false;
    if (spec?.critChance && Math.random() < spec.critChance) {
      isCrit = true;
      damage *= spec.critMult ?? 2;
    }

    damage = Math.max(1, Math.round(damage));
    enemy.hp -= damage;
    enemy.hitFlash = 120;
    this.state.stats.damageDealt += damage;

    // Update boss HP bar
    if (enemy.isBoss) {
      this.state.bossHp = Math.max(0, enemy.hp);
    }

    if (enemy.isBoss && !isCrit) {
      const recent=this.state.floatingTexts.find(t=>t.id===enemy.id && t.life>900);
      if(recent) recent.text=String(Number(recent.text)-damage);
      else this.state.floatingTexts.push({id:enemy.id,x:enemy.x+25,y:enemy.y-48,text:'-'+damage,color:'#ffd9af',opacity:1,vy:-45,life:1200,scale:1.12});
    } else if (isCrit) {
      this.addFloatingText(enemy.x + (Math.random() - 0.5) * 20, enemy.y - 18, `CRIT -${damage}`, '#FFD740', 1.3);
    } else {
      this.addFloatingText(enemy.x + (Math.random() - 0.5) * 20, enemy.y - 15, `-${damage}`, '#FF6B6B');
    }

    if (enemy.hp <= 0) {
      this.killEnemy(enemy, attribution);
    }
  }

  // ============================================================
  // ALLIED UNITS
  // ============================================================

  private spawnAlliedUnit(tower: Tower, unitType: 'soldier' | 'hero' | 'wolf' | 'golem' | 'skeleton' | 'archer' | 'pikeman' | 'paladin', spawnX?: number, spawnY?: number) {
    const stats: Record<string, { hp: number; damage: number; speed: number; range: number; attackCooldown: number }> = {
      soldier:  { hp: 120, damage: 25, speed: 1.5, range: 40, attackCooldown: 1200 },
      hero:     { hp: 400, damage: 80, speed: 2.0, range: 60, attackCooldown: 800 },
      wolf:     { hp: 80,  damage: 35, speed: 2.8, range: 35, attackCooldown: 900 },
      golem:    { hp: 300, damage: 50, speed: 0.8, range: 45, attackCooldown: 1500 },
      skeleton: { hp: 60,  damage: 20, speed: 1.8, range: 38, attackCooldown: 1000 },
      archer:   { hp: 80,  damage: 30, speed: 1.6, range: 80, attackCooldown: 1000 },
      pikeman:  { hp: 180, damage: 35, speed: 1.2, range: 45, attackCooldown: 1400 },
      paladin:  { hp: 350, damage: 60, speed: 1.8, range: 55, attackCooldown: 900 },
    };
    const s = stats[unitType];
    const lvlBonus = 1 + (tower.level - 1) * 0.4;

    // Reserve nearby road squares so idle troops stand watch outside the barracks.
    const posts = this.state.alliedUnits.filter(a => a.alive && a.towerId === tower.id);
    let patrolX = tower.x, patrolY = tower.y, best = Infinity;
    for (const key of this.state.pathCells) {
      const [col,row] = key.split(',').map(Number);
      const x = (col+.5)*CELL_SIZE, y = (row+.5)*CELL_SIZE;
      const distance = Math.hypot(x-tower.x, y-tower.y);
      if (distance > Math.max(1.5,tower.range)*CELL_SIZE) continue;
      const score = distance + (posts.some(a=> Math.hypot(x-a.patrolX,y-a.patrolY)<CELL_SIZE*.55) ? 5*CELL_SIZE : 0);
      if (score < best) { best=score; patrolX=x; patrolY=y; }
    }
    if (best === Infinity) {
      const angle=posts.length*2.4;
      patrolX+=Math.sin(angle)*CELL_SIZE*.74;
      patrolY+=Math.cos(angle)*CELL_SIZE*.74;
    }
    const unit: AlliedUnit = {
      id: nanoid(),
      towerId: tower.id,
      type: unitType,
      x: spawnX ?? tower.x + (Math.random() - 0.5) * 40,
      y: spawnY ?? tower.y + (Math.random() - 0.5) * 40,
      hp: Math.round(s.hp * lvlBonus),
      maxHp: Math.round(s.hp * lvlBonus),
      damage: Math.round(s.damage * lvlBonus),
      speed: s.speed,
      range: s.range,
      attackCooldown: s.attackCooldown,
      attackTimer: 0,
      targetId: null,
      alive: true,
      walkCycle: Math.random(),
      facingLeft: false,
      moveAngle: 0,
      patrolX, patrolY,
      patrolRadius: tower.range * CELL_SIZE * 0.8,
      returning: false,
    };
    this.state.alliedUnits.push(unit);
    if (unitType === 'hero' || unitType === 'paladin') SFX.heroSpawn();
    else SFX.allySpawn();
  }

  private updateAbilities(dt: number) {
    for (const ability of this.state.abilities) {
      if (ability.currentCooldown > 0) ability.currentCooldown -= dt;
      if (ability.active) {
        ability.activeTimer -= dt;
        if (ability.activeTimer <= 0) {
          ability.active = false;
          if (ability.type === 'goldRush') {
            this.state.goldRushActive = false;
          }
        }
      }
    }
  }

  activateAbility(type: string) {
    const ability = this.state.abilities.find(a => a.type === type);
    if (!ability || ability.currentCooldown > 0 || this.state.rewards.length || this.state.gameState!=="playing") return;
    const s=this.state;
    if(s.siegeCast && (type==="freezeWave"||type==="lightningStorm")){
      const boss=s.enemies.find(e=>e.id===s.siegeCast?.id);
      const spell=type==="freezeWave"?"Freeze":"Storm";
      const precise=boss&&siegeThreat(boss.type).counter===spell;
      s.exposedId=s.siegeCast.id;s.exposedMs=precise?8000:5400;s.siegeCast=null;
      this.showAnnouncement(precise?"Perfect counter · 8s exposed":"Charge broken · +55% damage",1700);
    }

    if(type==='goldRush' && this.state.boons.tempest){
      const storm=this.state.abilities.find(a=>a.type==='lightningStorm');
      if(storm)storm.currentCooldown=0;
    }
    ability.currentCooldown = ability.cooldown;
    ability.active = ability.duration > 0;
    ability.activeTimer = ability.duration;

    SFX.abilityActivate();
    if (type === 'lightningStorm') {
      // Scales with wave so it stays relevant late-game
      const stormDamage = 80 + this.state.stats.wave * 6;
      for (const enemy of this.state.enemies) {
        if (!enemy.alive || enemy.dying) continue;
        this.dealDamage(enemy, stormDamage, 'lightning', undefined, 'ability');
        this.spawnLightningParticles(540, 360, enemy.x, enemy.y);
      }
      this.triggerScreenShake(12, 600);
      this.addFloatingText(540, 200, '⚡ LIGHTNING STORM!', '#FFD700', 1.8);
    } else if (type === 'freezeWave') {
      for (const enemy of this.state.enemies) {
        if (!enemy.alive || enemy.dying) continue;
        enemy.frozen = true;
        enemy.frozenTimer = 4000;
        enemy.speed = 0;
      }
      this.addFloatingText(540, 200, '❄️ FREEZE WAVE!', '#4FC3F7', 1.8);
    } else if (type === 'goldRush') {
      this.state.goldRushActive = true;
      this.addFloatingText(540, 200, '💰 GOLD RUSH!', '#F4C842', 1.8);
    }

    this.notify();
  }

  // ============================================================
  // VISUAL EFFECTS
  // ============================================================

  private updateFloatingTexts(dt: number) {
    for (const ft of this.state.floatingTexts) {
      ft.y += ft.vy * (dt / 1000);
      ft.life -= dt;
      ft.opacity = Math.max(0, ft.life / 1200);
    }
  }

  private updateParticles(dt: number) {
    for (const p of this.state.particles) {
      p.x += p.vx * (dt / 1000);
      p.y += p.vy * (dt / 1000);
      p.vy += 200 * (dt / 1000); // gravity
      p.life -= dt;
      p.opacity = Math.max(0, p.life / p.maxLife);
    }
  }

  private updateScreenShake(dt: number) {
    const ss = this.state.screenShake;
    if (ss.timer > 0) {
      ss.timer -= dt;
      ss.intensity = ss.intensity * (ss.timer / ss.duration);
    } else {
      ss.intensity = 0;
    }
  }

  triggerScreenShake(intensity: number, duration: number) {
    this.state.screenShake = { intensity, duration, timer: duration };
  }

  private addFloatingText(x: number, y: number, text: string, color: string, scale = 1) {
    this.state.floatingTexts.push({
      id: nanoid(),
      x, y, text, color,
      opacity: 1,
      vy: -60,
      life: 1200,
      scale,
    });
  }

  private spawnDeathParticles(x: number, y: number, color: string) {
    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 * i) / 12 + Math.random() * 0.5;
      const speed = 80 + Math.random() * 120;
      this.state.particles.push({
        id: nanoid(), x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        color, size: 4 + Math.random() * 4,
        life: 600, maxLife: 600, opacity: 1,
      });
    }
  }

  private spawnExplosionParticles(x: number, y: number, color: string) {
    for (let i = 0; i < 16; i++) {
      const angle = (Math.PI * 2 * i) / 16;
      const speed = 100 + Math.random() * 150;
      this.state.particles.push({
        id: nanoid(), x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 80,
        color, size: 5 + Math.random() * 5,
        life: 800, maxLife: 800, opacity: 1,
      });
    }
  }

  private spawnLightningParticles(x1: number, y1: number, x2: number, y2: number) {
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = x1 + (x2 - x1) * t + (Math.random() - 0.5) * 20;
      const py = y1 + (y2 - y1) * t + (Math.random() - 0.5) * 20;
      this.state.particles.push({
        id: nanoid(), x: px, y: py,
        vx: (Math.random() - 0.5) * 30,
        vy: (Math.random() - 0.5) * 30,
        color: '#FFD700', size: 3 + Math.random() * 3,
        life: 300, maxLife: 300, opacity: 1,
      });
    }
  }

  private spawnImpactParticles(x: number, y: number, projType: string, color: string) {
    const count = projType === 'frost' ? 8 : projType === 'lightning' || projType === 'tesla' ? 6 : projType === 'poison' ? 10 : 5;
    const impactColors: Record<string, string> = {
      arrow: '#C8A96E',
      fireball: '#FF5722',
      cannonball: '#546E7A',
      frost: '#B3E5FC',
      lightning: '#FFD700',
      poison: '#76FF03',
      bolt: '#8D6E63',
      boulder: '#90A4AE',
      tesla: '#00E5FF',
    };
    const pColor = impactColors[projType] || color;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const speed = 40 + Math.random() * 80;
      this.state.particles.push({
        id: nanoid(),
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        color: pColor,
        size: 2 + Math.random() * 3,
        life: 300 + Math.random() * 200,
        maxLife: 500,
        opacity: 1,
      });
    }
  }

  private updateWaveAnnouncement(dt: number) {
    if (this.state.waveAnnouncement) {
      this.state.waveAnnouncement.timer -= dt;
      if (this.state.waveAnnouncement.timer <= 0) {
        this.state.waveAnnouncement = null;
      }
    }
  }

  private cleanupDead() {
    this.state.enemies = this.state.enemies.filter(e => e.alive || e.dying);
    this.state.projectiles = this.state.projectiles.filter(p => p.alive);
    this.state.floatingTexts = this.state.floatingTexts.filter(ft => ft.life > 0);
    this.state.particles = this.state.particles.filter(p => p.life > 0);
    this.state.alliedUnits = this.state.alliedUnits.filter(u => u.alive);
  }

  // ============================================================
  // TOWER PLACEMENT & MANAGEMENT
  // ============================================================

  canPlaceTower(col: number, row: number): boolean {
    if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0 || col >= GRID_COLS || row >= GRID_ROWS) return false;
    const key = `${col},${row}`;
    return !this.state.pathCells.has(key) && !this.state.towerCells.has(key);
  }

  placeTower(col: number, row: number, type: TowerType): boolean {
    if(this.state.rewards.length || this.state.gameState!=='playing')return false;
    const def = TOWER_DEFINITIONS[type];
    if (!def) return false;
    if (this.state.stats.gold < def.cost) return false;
    if (!this.canPlaceTower(col, row)) return false;

    const key = `${col},${row}`;
    const isPowerSpot = this.state.powerSpots.has(key);

    const tower: Tower = {
      id: nanoid(),
      type, col, row,
      x: col * CELL_SIZE + CELL_SIZE / 2,
      y: row * CELL_SIZE + CELL_SIZE / 2,
      level: 1,
      damage: def.damage,
      range: def.range,
      fireRate: def.fireRate,
      fireCooldown: 0,
      target: null,
      projectileType: def.projectileType,
      color: def.color,
      emoji: def.emoji,
      name: def.name,
      upgradeCost: def.upgradeCost,
      sellValue: Math.floor(def.cost * 0.6),
      specialEffect: def.specialEffect,
      splashRadius: def.splashRadius,
      targetingMode: 'first',
      spawnsUnits: def.spawnsUnits,
      unitType: def.unitType,
      spawnCooldown: def.spawnCooldown,
      spawnTimer: 2000, // first spawn quickly
      maxUnits: def.maxUnits,
      attackAnim: 0,
      attackAnimTimer: 0,
      powerBonus: isPowerSpot ? 1 : 0,
      spriteVariant: undefined,
    };

    applyTowerBoons(this.state,tower);
    this.state.towers.push(tower);
    this.state.towerCells.add(key);
    this.state.stats.gold -= def.cost;
    this.state.stats.towersPlaced++;
    this.state.stats.towerKills[type] = this.state.stats.towerKills[type] || 0;

    if (isPowerSpot) {
      this.addFloatingText(tower.x, tower.y - 30, 'Power Spot! +25% bonus', '#FFD700', 1.2);
    } else {
      this.addFloatingText(tower.x, tower.y - 30, 'Placed!', '#F4C842');
    }
    this.updateActiveSynergies();
    return true;
  }

  upgradeTower(towerId: string): boolean {
    if(this.state.rewards.length || this.state.gameState!=='playing')return false;
    const tower = this.state.towers.find(t => t.id === towerId);
    if (!tower || tower.level >= 3 || this.state.stats.gold < tower.upgradeCost) return false;

    this.state.stats.gold -= tower.upgradeCost;
    tower.level++;
    tower.damage = Math.round(tower.damage * 1.5);
    tower.range *= 1.15;
    tower.fireRate *= 1.2;
    tower.upgradeCost = Math.round(tower.upgradeCost * 1.8);
    tower.sellValue = Math.round(tower.sellValue * 1.4);
    if (tower.spawnCooldown) tower.spawnCooldown = Math.round(tower.spawnCooldown * 0.75);
    // Clear any manual sprite override so the level-based structure auto-applies
    tower.spriteVariant = undefined;
    this.addFloatingText(tower.x, tower.y - 30, `Level ${tower.level}!`, '#00E5FF', 1.2);
    return true;
  }

  /** At level 3, choose one of two specialization paths (level 4). */
  specializeTower(towerId: string, specId: string): boolean {
    if(this.state.rewards.length || this.state.gameState!=='playing')return false;
    const tower = this.state.towers.find(t => t.id === towerId);
    if (!tower || tower.level !== 3 || tower.specialization) return false;
    const options = TOWER_SPECIALIZATIONS[tower.type];
    const spec = options?.find(o => o.id === specId);
    if (!spec || this.state.stats.gold < spec.cost) return false;

    this.state.stats.gold -= spec.cost;
    tower.level = 4;
    tower.specialization = spec.id;
    tower.specEffects = spec.effects;
    tower.name = spec.name;
    if (spec.statMods.damage) tower.damage = Math.round(tower.damage * spec.statMods.damage);
    if (spec.statMods.range) tower.range *= spec.statMods.range;
    if (spec.statMods.fireRate) tower.fireRate *= spec.statMods.fireRate;
    if (spec.statMods.splashRadius && tower.splashRadius) tower.splashRadius *= spec.statMods.splashRadius;
    tower.sellValue = Math.round(tower.sellValue + spec.cost * 0.6);
    // Soul Harvester: skeletons rise twice as fast
    if (spec.id === 'soulharvest' && tower.spawnCooldown) {
      tower.spawnCooldown = Math.round(tower.spawnCooldown * 0.5);
    }

    this.addFloatingText(tower.x, tower.y - 34, `${spec.icon} ${spec.name}!`, '#FFD700', 1.35);
    this.spawnExplosionParticles(tower.x, tower.y, '#FFD700');
    this.triggerScreenShake(4, 250);
    SFX.towerUpgrade();
    this.notify();
    return true;
  }

  sellTower(towerId: string): boolean {
    if(this.state.rewards.length || this.state.gameState!=='playing')return false;
    const tower = this.state.towers.find(t => t.id === towerId);
    if (!tower) return false;
    this.state.stats.gold += tower.sellValue;
    this.addFloatingText(tower.x, tower.y - 30, `+${tower.sellValue}g`, '#F4C842');
    this.state.towers = this.state.towers.filter(t => t.id !== towerId);
    delete this.state.rallies[towerId];
    this.state.towerCells.delete(`${tower.col},${tower.row}`);
    // Remove allied units from this tower
    this.state.alliedUnits = this.state.alliedUnits.filter(u => u.towerId !== towerId);
    if (this.state.selectedTowerId === towerId) this.state.selectedTowerId = null;
    this.updateActiveSynergies();
    return true;
  }

  private updateActiveSynergies() {
    const synergies: Array<{ name: string; description: string }> = [];
    const seen = new Set<string>();
    for (const synergy of TOWER_SYNERGIES) {
      if (seen.has(synergy.name)) continue;
      const [t1, t2] = synergy.towers;
      // Find all towers of each type
      const towers1 = this.state.towers.filter(t => t.type === t1);
      const towers2 = this.state.towers.filter(t => t.type === t2);
      // Check if any pair is within range
      for (const a of towers1) {
        for (const b of towers2) {
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          if (Math.sqrt(dx * dx + dy * dy) <= synergy.range * CELL_SIZE) {
            synergies.push({ name: synergy.name, description: synergy.description });
            seen.add(synergy.name);
            break;
          }
        }
        if (seen.has(synergy.name)) break;
      }
    }
    this.state.activeSynergies = synergies;
  }

  setTowerSpriteVariant(towerId: string, variant: number) {
    const tower = this.state.towers.find(t => t.id === towerId);
    if (tower) { tower.spriteVariant = variant; this.notify(); }
  }

  setTargetingMode(towerId: string, mode: TargetingMode) {
    const tower = this.state.towers.find(t => t.id === towerId);
    if (tower) { tower.targetingMode = mode; this.notify(); }
  }

  selectTowerType(type: TowerType | null) {
    this.state.command=null;
    this.state.selectedTowerType = type;
    this.state.selectedTowerId = null;
    this.notify();
  }

  selectTower(towerId: string | null) {
    this.state.command=null;
    this.state.selectedTowerId = towerId;
    this.state.selectedTowerType = null;
    this.notify();
  }

   toggleEndlessMode() {
    if(this.state.trial||this.state.lastStand)return;
    this.state.endlessMode = !this.state.endlessMode;
    this.notify();
  }
  setSpeed(multiplier: number) {
    this.state.speedMultiplier = Math.max(1, Math.min(4, multiplier));
    this.notify();
  }
  private notify() {
    this.onStateChange({ ...this.state });
  }
}

export function orderWave(s:GameEngineState){return s.stats.wave+Number(!s.waveInProgress)}
