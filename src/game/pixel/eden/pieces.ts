/** P4: which drawing makes each key of the Eden art contract (src/game/eden/art.ts: `edenKeys`). DOM-free. */
import type { ArchetypeId } from '../../../data/calls';
import type {
  FeatureId,
  ImprovementId,
  MissionKind,
  RunOrder,
  ShuttleUpgradeId,
  TerrainId,
} from '../../../shared/colony/types';
import type {
  ActTwoSite,
  AlertTierGlyph,
  ConvoyLook,
  InterceptOutcome,
  PodMark,
  ProbeState,
  SettlementTier,
  StorySite,
  TerrainLook,
} from '../../eden/art';
import type { PixelBuffer } from '../buffer';
import {
  borderEdge,
  borderFill,
  contestedDecal,
  hoverRing,
  intelDecal,
  pulseRing,
  riverArm,
  roadArm,
  roadHub,
  routeArm,
  salvageSiteDecal,
  selectRing,
  strikeArm,
  targetDecal,
  zoneEdge,
  zoneFill,
} from './decals';
import {
  aegisForce,
  aegisInbound,
  aegisLaunch,
  attackWarning,
  battleBeacon,
  coveringFire,
  dropshipCraft,
  salvagePickup,
  secondShuttleCraft,
  shuttleCraft,
  squadMarker,
  storyBeacon,
} from './markers';
import {
  constructionModel,
  featureModel,
  improvementModel,
  settlementModel,
  storyModel,
  wallCore,
  wallSegment,
} from './models';
import { fogTile, terrainTile } from './terrain';
import { lookTile } from './regionTerrain';
import { broadRiverArm, restorableDecal, restoringDecal, roadLoop, uplinkSilent } from './regions';
import { kindlingBeaconFix, kindlingWreckMarker } from '../ember/kindling';
import { field, pulse, quiet, quietEdge, reconCraft, sweep } from './signal';
import { actTwoSite, convoyLane, convoyModel, probeState } from './actTwo';
import { callLeadMark, callLinkMark, callMarker, callRing, callRingLast, callSpent } from './calls';
import { cinderDrop, foundryRuin, orbitalStrike } from './ground';
import {
  alertTierIcon,
  interceptCard,
  lockIcon,
  podGlyph,
  runOrderIcon,
  tableBackdrop,
  upgradeIcon,
} from './ui';

/** The pixel art of one contract key, or null for a key this module does not know. */
export function pieceArt(key: string): PixelBuffer | null {
  const [, kind, a, b] = key.split('.');
  const n = Number(a) || 0;
  switch (kind) {
    case 'terrain':
      return a && b !== undefined
        ? terrainTile(a as TerrainId, b === 'site' ? 'site' : Number(b))
        : null;
    case 'look':
      return a && b !== undefined
        ? lookTile(a as TerrainLook, b === 'site' ? 'site' : Number(b))
        : null;
    case 'restore':
      return a === 'open' ? restorableDecal() : restoringDecal(Number(b) || 0);
    case 'uplink':
      return uplinkSilent();
    case 'fog':
      return fogTile(n);
    case 'river':
      return a === 'broad' ? broadRiverArm(Number(b) || 0) : riverArm(n);
    case 'road':
      if (a === 'loop') return roadLoop();
      return a === 'hub' ? roadHub() : roadArm(n);
    case 'feature':
      return featureModel(a as FeatureId);
    case 'improvement':
      return improvementModel(a as Exclude<ImprovementId, 'road'>);
    case 'construction':
      return constructionModel();
    case 'settlement':
      return settlementModel(n as SettlementTier);
    case 'shuttle':
      return a === 'second' ? secondShuttleCraft() : shuttleCraft();
    case 'select':
      return selectRing();
    case 'hover':
      return hoverRing();
    case 'border':
      return a === 'fill' ? borderFill() : borderEdge(n);
    case 'zone':
      return a === 'fill' ? zoneFill() : zoneEdge(n);
    case 'pulse':
      return pulseRing();
    case 'squad':
      return squadMarker();
    case 'dropship':
      return dropshipCraft();
    case 'covering':
      return coveringFire(n);
    case 'target':
      return targetDecal(a as MissionKind);
    case 'intel':
      return intelDecal(a === 'full' ? 'full' : 'partial');
    case 'route':
      return routeArm(n);
    case 'strike':
      return strikeArm(n);
    case 'beacon':
      return a === 'story' ? storyBeacon() : battleBeacon();
    case 'pod':
      return podGlyph(a as PodMark);
    case 'wall':
      return a === 'core' ? wallCore() : wallSegment(n);
    case 'contested':
      return contestedDecal(n);
    case 'attack':
      return attackWarning();
    case 'aegis':
      return a === 'inbound' ? aegisInbound() : a === 'force' ? aegisForce() : aegisLaunch();
    case 'intercept':
      return interceptCard(a as InterceptOutcome);
    case 'order':
      return runOrderIcon(a as RunOrder);
    case 'upgrade':
      return upgradeIcon(a as ShuttleUpgradeId);
    case 'icon':
      return lockIcon();
    case 'alert':
      return alertTierIcon(n as AlertTierGlyph);
    case 'story':
      return storyModel(a as StorySite);
    case 'salvage':
      return a === 'site' ? salvageSiteDecal() : salvagePickup();
    case 'kindling':
      return a === 'fix'
        ? kindlingBeaconFix()
        : kindlingWreckMarker(Number(b) || 1, Number(key.split('.')[4]) || 0);
    case 'signal':
      if (a === 'pulse') return pulse(Number(b) || 1, Number(key.split('.')[4]) || 0);
      if (a === 'quiet') return quiet(Number(b) || 1);
      if (a === 'edge') return quietEdge(Number(b) || 0);
      if (a === 'field') return field(Number(b) || 0);
      return null;
    case 'sweep':
      return sweep(n);
    case 'recon':
      return reconCraft(n);
    case 'ground':
      if (a === 'strike') return orbitalStrike(Number(b) || 0);
      if (a === 'drop') return cinderDrop(Number(b) || 0);
      if (a === 'foundry_ruin') return foundryRuin();
      return null;
    case 'act2': {
      const [c, d] = key.split('.').slice(4);
      if (a === 'site') return actTwoSite(b as ActTwoSite);
      if (a === 'probe') return probeState(b as ProbeState);
      if (a === 'convoy') return convoyModel(b as ConvoyLook, Number(c) || 0, d === 'w');
      if (a === 'route') return convoyLane(b === 'river' ? 'river' : 'highway', Number(c) || 0);
      return null;
    }
    case 'call': {
      const c = Number(key.split('.')[4]) || 0;
      if (a === 'marker') return callMarker(b as ArchetypeId, c);
      if (a === 'spent') return callSpent(b as ArchetypeId);
      if (a === 'ring') return callRing(Number(b) || 0);
      if (a === 'last') return callRingLast(Number(b) || 0, c);
      return b === 'link' ? callLinkMark() : callLeadMark();
    }
    case 'backdrop':
      return tableBackdrop();
    default:
      return null;
  }
}
