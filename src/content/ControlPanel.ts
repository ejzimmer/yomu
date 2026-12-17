import type { JimakuEntry, JimakuFile } from '../jimaku/jimaku.ts';

export type PanelStatus =
  | { kind: 'waiting' }
  | { kind: 'syncing' }
  | { kind: 'synced' }
  | { kind: 'unsynced' }
  | { kind: 'needs-api-key' }
  | { kind: 'not-found' }
  | { kind: 'failed'; message: string };

export type PanelState = {
  status: PanelStatus;
  entries: JimakuEntry[];
  entryId: number | undefined;
  files: JimakuFile[];
  fileUrl: string | undefined;
  nudge: number;
  hidden: boolean;
};

export type PanelActions = {
  chooseEntry(entryId: number): void;
  chooseFile(url: string): void;
  nudge(milliseconds: number): void;
  setHidden(hidden: boolean): void;
  loadLocalFile(text: string): void;
  openOptions(): void;
};

const STATUS_TEXT: Record<PanelStatus['kind'], string> = {
  waiting: 'Finding subtitles…',
  syncing: 'Syncing…',
  synced: 'Synced',
  unsynced: 'Not synced: Crunchyroll’s own subtitles didn’t load',
  'needs-api-key': 'Add your Jimaku API key',
  'not-found': 'No Japanese subtitles found',
  failed: 'Something went wrong',
};

const NUDGE_STEP = 500;

function describeEntry(entry: JimakuEntry) {
  return entry.english_name && entry.english_name !== entry.name
    ? `${entry.name} (${entry.english_name})`
    : entry.name;
}

function createLabelledField(labelText: string, field: HTMLElement) {
  const label = document.createElement('label');
  label.className = 'yomu-field';
  const caption = document.createElement('span');
  caption.textContent = labelText;
  label.append(caption, field);
  return label;
}

function createButton(text: string, tooltip: string, onClick: () => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.title = tooltip;
  button.setAttribute('aria-label', tooltip);
  button.addEventListener('click', onClick);
  return button;
}

function replaceOptions(
  select: HTMLSelectElement,
  options: { value: string; text: string }[],
  value: string | undefined,
) {
  select.replaceChildren(
    ...options.map((option) => {
      const element = document.createElement('option');
      element.value = option.value;
      element.textContent = option.text;
      return element;
    }),
  );
  select.value = value ?? '';
  select.disabled = options.length === 0;
}

/** The 字 button over the video and the panel it opens: status, which subtitles, and timing. */
export class ControlPanel {
  readonly element = document.createElement('div');
  private readonly toggle: HTMLButtonElement;
  private readonly panel = document.createElement('div');
  private readonly status = document.createElement('p');
  private readonly apiKeyButton: HTMLButtonElement;
  private readonly entrySelect = document.createElement('select');
  private readonly fileSelect = document.createElement('select');
  private readonly nudgeValue = document.createElement('output');
  private readonly showCheckbox = document.createElement('input');

  constructor(actions: PanelActions) {
    this.element.className = 'yomu-controls';
    this.toggle = createButton('字', 'Japanese subtitles', () => {
      this.panel.hidden = !this.panel.hidden;
    });
    this.toggle.className = 'yomu-toggle';

    this.panel.className = 'yomu-panel';
    this.panel.hidden = true;
    this.status.className = 'yomu-status';
    this.apiKeyButton = createButton(
      'Settings',
      'Open settings',
      actions.openOptions,
    );

    this.entrySelect.addEventListener('change', () =>
      actions.chooseEntry(Number(this.entrySelect.value)),
    );
    this.fileSelect.addEventListener('change', () =>
      actions.chooseFile(this.fileSelect.value),
    );

    const nudgeRow = document.createElement('div');
    nudgeRow.className = 'yomu-nudge';
    nudgeRow.append(
      createButton('−', 'Show subtitles earlier', () =>
        actions.nudge(-NUDGE_STEP),
      ),
      this.nudgeValue,
      createButton('+', 'Show subtitles later', () =>
        actions.nudge(NUDGE_STEP),
      ),
    );

    this.showCheckbox.type = 'checkbox';
    this.showCheckbox.addEventListener('change', () =>
      actions.setHidden(!this.showCheckbox.checked),
    );

    const localFile = document.createElement('input');
    localFile.type = 'file';
    localFile.accept = '.srt,.ass,.ssa,.vtt';
    localFile.addEventListener('change', async () => {
      const file = localFile.files?.[0];
      if (file) actions.loadLocalFile(await file.text());
      localFile.value = '';
    });

    this.panel.append(
      this.status,
      this.apiKeyButton,
      createLabelledField('Show', this.entrySelect),
      createLabelledField('File', this.fileSelect),
      createLabelledField('Timing', nudgeRow),
      createLabelledField('On', this.showCheckbox),
      createLabelledField('Own file', localFile),
    );
    this.element.append(this.toggle, this.panel);
  }

  attachTo(container: Element) {
    if (this.element.parentElement !== container)
      container.append(this.element);
  }

  render(state: PanelState) {
    const { status } = state;
    this.status.textContent =
      status.kind === 'failed'
        ? `${STATUS_TEXT.failed}: ${status.message}`
        : STATUS_TEXT[status.kind];
    this.toggle.dataset.status = status.kind;
    this.apiKeyButton.hidden = status.kind !== 'needs-api-key';
    replaceOptions(
      this.entrySelect,
      state.entries.map((entry) => ({
        value: String(entry.id),
        text: describeEntry(entry),
      })),
      state.entryId === undefined ? undefined : String(state.entryId),
    );
    replaceOptions(
      this.fileSelect,
      state.files.map((file) => ({ value: file.url, text: file.name })),
      state.fileUrl,
    );
    this.nudgeValue.textContent = `${state.nudge > 0 ? '+' : ''}${(state.nudge / 1000).toFixed(1)}s`;
    this.showCheckbox.checked = !state.hidden;
  }
}
