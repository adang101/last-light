/** Follow a notice to the thing itself (M4h). */
import type { NoticeTarget } from './model';

export interface Places {
  showHex(hex: string): void;
  /** The strike cards, with their answers. */
  showStrikes(): void;
  openMission(missionId: string): void;
  openMissionEvent(missionId: string): void;
  openCall(id: string): void;
  showRoom(roomId: string): void;
  openStory(view: 'event' | 'wake' | 'hold' | 'wreck' | 'convoy' | 'wren'): void;
  openResearch(): void;
  openCraft(room: 'fabricator' | 'foundry'): void;
  openBuild(): void;
  /** The Shuttle Bay sheet, where a shot-down shuttle is rebuilt. */
  openShuttleBay(): void;
}

export function goTo(places: Places, target: NoticeTarget): void {
  switch (target.kind) {
    case 'strike':
      return places.showStrikes();
    case 'hex':
      return places.showHex(target.hex);
    case 'mission':
      return places.openMission(target.missionId);
    case 'midEvent':
      return places.openMissionEvent(target.missionId);
    case 'call':
      return places.openCall(target.callId);
    case 'room':
      return places.showRoom(target.roomId);
    case 'story':
      return places.openStory(target.view);
    case 'research':
      return places.openResearch();
    case 'craft':
      return places.openCraft(target.room);
    case 'build':
      return places.openBuild();
    case 'shuttleBay':
      return places.openShuttleBay();
  }
}
