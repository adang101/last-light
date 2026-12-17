/**
 * The scene's people UI: builds the roster, the room list and the worker list as `PickList`s from the pure
 * plans in `assignPlan.ts`, and runs the choices through `host.dispatch`.
 */
import { t } from '../../i18n';
import type Phaser from 'phaser';
import {
  ROSTER_SORTS,
  changedJobs,
  roomCandidates,
  rosterRows,
  workerCandidates,
} from './assignPlan';
import type { RosterSort } from './assignPlan';
import { fullName, jobText, roomName } from './colonyText';
import { crewCandidates } from './incidentModel';
import { roomIncidentView } from '../../shared/colony';
import type { ColonyUiHost } from './interaction';
import { PickList } from './PickList';
import { spanText } from '../squads/squadText';
import type { PickPlace, PickRow } from './PickList';
import { bindPeopleUi } from './peopleActions';
import type { PeopleUiApi } from './peopleActions';

const oneDecimal = (n: number): string => (Math.round(n * 10) / 10).toString();

export class PeopleUi implements PeopleUiApi {
  readonly list: PickList;
  private sort: RosterSort = 'name';

  constructor(
    scene: Phaser.Scene,
    private readonly host: ColonyUiHost,
    private readonly placeFn: () => PickPlace,
    /** Show a line on the event line. */
    private readonly note: (line: string) => void,
  ) {
    this.list = new PickList(scene);
    bindPeopleUi(this);
  }

  destroy(): void {
    bindPeopleUi(null);
  }

  get isOpen(): boolean {
    return this.list.isOpen;
  }

  close(): void {
    this.list.close_();
  }

  /** Keep an open list in step with the screen size. */
  relayout(): void {
    if (this.list.isOpen) this.list.layout(this.placeFn());
  }

  // --- roster ----------------------------------------------------------------------------------------
  private rosterRows(): PickRow[] {
    const state = this.host.state;
    return rosterRows(state, this.sort).map((r): PickRow => {
      const skill = t(`skill.${r.best.skill}.name`);
      let detail = t('ui.colony.people.roster_detail', {
        job: r.job,
        skill,
        level: r.best.level,
      });
      if (r.locked) detail += ` · ${t('ui.colony.people.tag_locked')}`;
      const hurt = r.injuredMinutes > 0;
      return {
        id: r.colonistId,
        label: r.name,
        detail,
        tag: hurt
          ? t('ui.colony.people.tag_injured', { span: spanText(r.injuredMinutes) })
          : t('ui.colony.people.morale_tag', { morale: Math.round(r.morale) }),
        tagWarn: hurt || r.striking || r.morale < 40,
        onPick: () => this.host.select({ kind: 'colonist', id: r.colonistId }),
      };
    });
  }

  openRoster(): void {
    this.host.setMode({ kind: 'browse' });
    this.list.open(
      {
        title: t('ui.colony.people.roster_title'),
        rows: this.rosterRows(),
        tabs: ROSTER_SORTS.map((id) => ({ id, labelKey: `ui.colony.people.roster_sort_${id}` })),
        activeTab: this.sort,
        onTab: (id) => {
          this.sort = id as RosterSort;
          this.list.setRows(this.rosterRows(), id);
        },
        action: { labelKey: 'ui.colony.people.auto_assign', onClick: () => this.autoAssign() },
      },
      this.placeFn(),
    );
  }

  private autoAssign(): void {
    const before = this.host.state;
    const err = this.host.dispatch({ type: 'autoAssign' });
    if (err) return;
    const line = t('ui.colony.people.auto_assign_done', {
      count: changedJobs(before, this.host.state),
    });
    this.note(line);
    this.list.setNotice(line);
    this.list.setRows(this.rosterRows());
  }

  // --- send a colonist to a room -----------------------------------------------------------------------
  openRoomList(colonistId: string): void {
    const state = this.host.state;
    const c = state.colonists.find((x) => x.id === colonistId);
    if (!c) return;
    const rows = roomCandidates(state, colonistId).map((cand): PickRow => {
      const room = state.rooms.find((r) => r.id === cand.roomId)!;
      return {
        id: cand.roomId,
        label: t('ui.colony.people.room_label', { room: roomName(room), layer: room.layer }),
        detail: t('ui.colony.people.room_detail', {
          fit: oneDecimal(cand.fit),
          staffed: cand.staffed,
          cap: cand.capacity,
        }),
        tag: cand.current
          ? t('ui.colony.people.tag_here')
          : cand.doubled
            ? t('ui.colony.people.tag_double')
            : undefined,
        dim: cand.current,
        onPick: () => this.assign(colonistId, cand.roomId),
      };
    });
    this.list.open(
      {
        title: t('ui.colony.people.rooms_title', { name: fullName(c) }),
        rows,
        emptyText: t('ui.colony.people.rooms_empty'),
      },
      this.placeFn(),
    );
  }

  // --- add a worker to a room --------------------------------------------------------------------------
  openWorkerList(roomId: string): void {
    const state = this.host.state;
    const room = state.rooms.find((r) => r.id === roomId);
    if (!room) return;
    const rows = workerCandidates(state, roomId).map((cand): PickRow => {
      const c = state.colonists.find((x) => x.id === cand.colonistId)!;
      let detail = t('ui.colony.people.worker_detail', {
        job: jobText(state, c),
        fit: oneDecimal(cand.fit),
        morale: Math.round(c.morale),
      });
      if (cand.locked) detail += ` · ${t('ui.colony.people.tag_locked')}`;
      return {
        id: cand.colonistId,
        label: fullName(c),
        detail,
        tag: cand.doubled ? t('ui.colony.people.tag_double') : undefined,
        onPick: () => this.assign(cand.colonistId, roomId),
      };
    });
    this.list.open(
      {
        title: t('ui.colony.people.workers_title', { room: roomName(room) }),
        rows,
        emptyText: t('ui.colony.people.add_worker_none'),
      },
      this.placeFn(),
    );
  }

  // --- send crew to an incident (M3e) ---------------------------------------------------------------------
  private crewRows(roomId: string): PickRow[] {
    const state = this.host.state;
    return crewCandidates(state, roomId, state.minute).map((c): PickRow => ({
      id: c.id,
      label: c.name,
      detail: t('ui.colony.incident.crew_detail', { job: c.job, rate: oneDecimal(c.answer) }),
      tag: c.doubled ? t('ui.colony.incident.crew_trait') : undefined,
      keepOpen: true,
      onPick: () => this.sendCrew(roomId, [c.id]),
    }));
  }

  openCrewList(roomId: string): void {
    const state = this.host.state;
    const room = state.rooms.find((r) => r.id === roomId);
    const view = roomIncidentView(state, roomId);
    if (!room || !view) return;
    this.list.open(
      {
        title: t('ui.colony.incident.crew_title', {
          room: roomName(room),
          free: view.respondersFree,
        }),
        rows: this.crewRows(roomId),
        action: {
          labelKey: 'ui.colony.incident.send_best',
          vars: { n: view.respondersFree },
          onClick: () => {
            const best = crewCandidates(this.host.state, roomId, this.host.state.minute)
              .slice(0, roomIncidentView(this.host.state, roomId)?.respondersFree ?? 0)
              .map((c) => c.id);
            if (best.length > 0) this.sendCrew(roomId, best);
          },
        },
        emptyText: t('ui.colony.incident.no_crew'),
      },
      this.placeFn(),
    );
  }

  /** Send these colonists to the room's incidents; the list stays open while the room can take more. */
  sendCrew(roomId: string, colonistIds: string[]): boolean {
    const err = this.host.dispatch({ type: 'sendCrew', roomId, colonistIds });
    if (err) return false;
    const view = roomIncidentView(this.host.state, roomId);
    const rows = this.crewRows(roomId);
    const line = t('ui.colony.incident.sent', { n: colonistIds.length });
    this.note(line);
    if (!this.list.isOpen) return true;
    if (!view || view.respondersFree === 0 || view.incidents.length === 0 || rows.length === 0) {
      this.list.close_();
      return true;
    }
    this.list.setRows(rows);
    this.list.setNotice(
      t('ui.colony.incident.sent_more', { n: colonistIds.length, free: view.respondersFree }),
    );
    return true;
  }

  /** Assign and tell the player; failures are already shown by `dispatch`. */
  assign(colonistId: string, roomId: string): boolean {
    const c = this.host.state.colonists.find((x) => x.id === colonistId);
    const room = this.host.state.rooms.find((r) => r.id === roomId);
    if (!c || !room) return false;
    const err = this.host.dispatch({ type: 'assign', colonistId, roomId });
    if (err) return false;
    this.note(t('ui.colony.people.assigned', { name: fullName(c), room: roomName(room) }));
    return true;
  }
}
