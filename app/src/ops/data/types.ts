/** A sector's status, worked out from its required items (sectorStatus in tasks.ts); never stored. */
export type BuildStatus = 'none' | 'progress' | 'complete';

/** Organisational only: where a sector is listed. It never decides what blocks a sector has. */
export type GroupId = 'ibjjf' | 'third' | 'ops';

/** The five floorplans, in their standard order. */
export type PlanKey = 'G' | 'A' | 'B' | 'C' | 'D';

export type BlockKey = 'mainMat' | 'netMat' | 'instr' | 'info' | 'install' | 'link';

export type CustomKind = 'pdf' | 'checklist' | 'text' | 'link' | 'gallery';

export interface Person {
  id: string;
  name: string;
  /** Job title. */
  role: string;
  email: string;
  /** Inactive people are hidden from every assignment field; their record and history stay. */
  active: boolean;
  deactivatedAt?: string;
  deactivatedBy?: string;
  /** Set when added by name only from an assignment field. */
  addedInlineAt?: string;
}

/** An uploaded PDF. The bytes live in the file store under `id`. */
export interface FileRef {
  id: string;
  name: string;
  size: number;
  pages: number;
  uploadedAt: string;
  uploadedBy?: string | null;
  /** Degrees clockwise the plan is turned when shown. Display only: the stored file is untouched. */
  rotation?: Rotation;
}

export type Rotation = 0 | 90 | 180 | 270;

/** A required plan is done exactly when its PDF is uploaded; there is no status to set. */
export interface PlanSlot {
  required: boolean;
  file?: FileRef;
  /** When the file this one replaced was uploaded. */
  prevUploadedAt?: string;
}

export interface MatRow {
  id: string; item: string; qty: number; note?: string; checked: boolean;
  /** The material-list group it sits under (a MatGroup id). None: the list's own lines, shown first. */
  group?: string;
  /** Packing: the box it's in, the pallet that box is on, and the truck (a Truck id) that pallet is on. Optional: empty means not assigned yet. */
  box?: string;
  pallet?: string;
  truck?: string;
}

/** A named section of a material list, e.g. "Scoring Table". Optional: a list without groups is flat. */
export interface MatGroup { id: string; name: string }
export interface Step { id: string; text: string; done: boolean }
export interface InfoRow { id: string; label: string; value: string }

/** Who did something, and when. */
export interface Stamp { by: string; at: string }

/**
 * A written block (list, steps, information, link, photos) has no status to set: it is empty or it
 * holds something. These record who last changed its content, and whether it is frozen as final.
 */
export interface ContentMeta {
  edited?: Stamp;
  /** Locked from editing until someone unlocks it. Optional; never required. */
  final?: Stamp;
  /** The last unlock, kept so the history shows who reopened a final block. */
  unlocked?: Stamp;
}

interface BlockBase extends ContentMeta { on: boolean }
export interface MatBlock extends BlockBase { rows: MatRow[]; groups?: MatGroup[] }
export interface StepBlock extends BlockBase { steps: Step[] }
export interface InfoBlock extends BlockBase { rows: InfoRow[] }
export interface LinkBlock extends BlockBase { label: string; url: string }

export interface Blocks {
  mainMat: MatBlock;
  netMat: MatBlock;
  instr: StepBlock;
  info: InfoBlock;
  install: StepBlock;
  link: LinkBlock;
}

export interface Shot { id: string; title: string; caption: string }

/** PDF blocks are done exactly when their file is uploaded; every other kind is written content. */
export interface CustomBlock extends ContentMeta {
  id: string;
  kind: CustomKind;
  name: string;
  /** Off keeps the content but hides the block everywhere. */
  on: boolean;
  rows?: MatRow[];
  steps?: Step[];
  shots?: Shot[];
  label?: string;
  url?: string;
  file?: FileRef;
  foot?: string;
}

/** What has been decided about one task: each required plan and each enabled block is a task. */
export interface TaskState {
  /** ISO date. Unset: the build day minus the item's lead time. */
  due?: string;
  /** Person id, or '' for unassigned. Unset: the sector's owner (lead for instructions and installation). */
  who?: string;
  note?: { text: string; by: string; at: string };
}

export interface Sector {
  id: string;
  name: string;
  group: GroupId;
  leadId: string;
  ownerId: string;
  location: string;
  /** Build day, ISO date. */
  day: string;
  from: string;
  to: string;
  /** Staff-type sectors that genuinely need no floorplan: shown as "—" instead of "Not set". */
  noFloorplans?: boolean;
  plans: Record<PlanKey, PlanSlot>;
  blocks: Blocks;
  custom: CustomBlock[];
  archived?: { at: string; by: string; reason: string };
  /** A line linking to a related sector, e.g. the goodie bag booth and assembly line. */
  xref?: { sectorId: string; text: string; tail: string };
  packetPrintedAt?: string;
  contentChangedAt?: string;
  /** Keyed by plan key, block key or custom block id. */
  tasks?: Record<string, TaskState>;
}

/**
 * A hired truck, shared by every sector. Known first by its load order (T1, T2…); its colour and a
 * note (company, plate) are added when it turns up. Lines point at the truck, so changing it here
 * changes every line on it.
 */
export interface Truck { id: string; number: number; color?: string; note?: string }

export interface OpsData {
  version: 1;
  people: Person[];
  /** The event's trucks, in load order. */
  trucks?: Truck[];
  sectors: Sector[];
  /** When task assignments last changed, shown on the Team page so a meeting knows it is current. */
  tasksUpdated?: { at: string; by: string };
}
