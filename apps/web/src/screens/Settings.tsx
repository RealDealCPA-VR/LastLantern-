import { useStore } from '../store';
import { Modal, Segmented, Slider, Toggle } from '../ui/primitives';
import { audio } from '../audio/engine';

export function SettingsModal() {
  const open = useStore((s) => s.settingsOpen);
  const prefs = useStore((s) => s.prefs);
  const setPrefs = useStore((s) => s.setPrefs);
  const set = useStore((s) => s.set);
  const info = useStore((s) => s.info);
  if (!open) return null;
  return (
    <Modal title="Settings" onClose={() => set({ settingsOpen: false })}>
      <section className="settings-group">
        <h3>Sound</h3>
        <Toggle label="Mute everything" checked={prefs.muted} onChange={(muted) => setPrefs({ muted })} />
        <Slider label="Master" value={prefs.master} onChange={(master) => setPrefs({ master })} />
        <Slider label="Ambience (rain, fire, wind)" value={prefs.ambience} onChange={(ambience) => setPrefs({ ambience })} />
        <Slider label="Music" value={prefs.music} onChange={(music) => setPrefs({ music })} />
        <Slider
          label="Effects"
          value={prefs.sfx}
          onChange={(v) => {
            setPrefs({ sfx: v });
            audio.cue('select');
          }}
        />
        <p className="hint">All sound is synthesised live in your browser. Cues only ever play for public events or your own actions.</p>
      </section>
      <section className="settings-group">
        <h3>Comfort &amp; accessibility</h3>
        <Segmented
          label="Motion"
          value={prefs.motion}
          onChange={(motion) => setPrefs({ motion })}
          options={[
            { value: 'system', label: 'Follow system' },
            { value: 'reduced', label: 'Reduced' },
            { value: 'full', label: 'Full' },
          ]}
          hint="Reduced motion stills the rain, flames and parallax, and softens lightning."
        />
        <Segmented
          label="Contrast"
          value={prefs.contrast}
          onChange={(contrast) => setPrefs({ contrast })}
          options={[
            { value: 'normal', label: 'Atmospheric' },
            { value: 'high', label: 'High contrast' },
          ]}
        />
        <Segmented
          label="Text size"
          value={prefs.textScale}
          onChange={(textScale) => setPrefs({ textScale })}
          options={[
            { value: 0.9, label: 'Small' },
            { value: 1, label: 'Default' },
            { value: 1.15, label: 'Large' },
            { value: 1.3, label: 'Larger' },
          ]}
        />
        <Toggle label="Show timestamps in chat" checked={prefs.timestamps} onChange={(timestamps) => setPrefs({ timestamps })} />
        <Toggle label="Low-power scenes" hint="Fewer particles and a lighter weather layer for older devices." checked={prefs.lowPower} onChange={(lowPower) => setPrefs({ lowPower })} />
      </section>
      {info && (
        <p className="hint server-line">
          {info.name} · v{info.version} · ruleset {info.rulesetVersion}
          {info.llmAvailable ? ' · AI-voiced bots available' : ''}
        </p>
      )}
    </Modal>
  );
}
