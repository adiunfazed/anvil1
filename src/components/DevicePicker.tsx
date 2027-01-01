import { CircleAlert } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { brandSuggestions, deviceByKey, detectDevice, joinBrandModel, orderedDevices, splitBrandModel, type DeviceKey } from '../lib/devices';

interface Props {
  itemName: string;
  brandModel: string;
  shopType: string;
  history: { itemName: string; brandModel: string | null }[];
  error?: string | null;
  onChange: (itemName: string, brandModel: string) => void;
}

/**
 * Tap the device → tap or type the brand → type the model (optional).
 * Brands this shop has used before are suggested first. Mount with a new
 * `key` to load different values (e.g. after picking a past item).
 */
export function DevicePicker({ itemName, brandModel, shopType, history, error, onChange }: Props) {
  const initialDevice = detectDevice(itemName);
  const [device, setDevice] = useState<DeviceKey | null>(initialDevice);
  // Keep an existing entry's own wording (e.g. "Bluetooth speaker") until a tile is tapped.
  const [label, setLabel] = useState(itemName);
  const [otherName, setOtherName] = useState(initialDevice === 'other' ? itemName : '');
  const split = splitBrandModel(brandModel, initialDevice ? deviceByKey(initialDevice).brands : []);
  const [brand, setBrand] = useState(split.brand);
  const [model, setModel] = useState(split.model);
  const ids = { device: useId(), other: useId(), brand: useId(), model: useId(), error: useId() };

  const brands = useMemo(() => (device && device !== 'other' ? brandSuggestions(device, history) : []), [device, history]);
  const devices = orderedDevices(shopType);

  function emit(next: { device?: DeviceKey | null; label?: string; otherName?: string; brand?: string; model?: string }) {
    const d = next.device !== undefined ? next.device : device;
    const l = next.label ?? label;
    const o = next.otherName ?? otherName;
    const name = d === 'other' ? o : l;
    onChange(name, joinBrandModel(next.brand ?? brand, next.model ?? model));
  }

  function chooseDevice(key: DeviceKey) {
    const def = deviceByKey(key);
    setDevice(key);
    setLabel(def.itemName);
    emit({ device: key, label: def.itemName });
    if (key === 'other') requestAnimationFrame(() => document.getElementById(ids.other)?.focus());
  }

  const def = device ? deviceByKey(device) : null;

  return (
    <>
      <div className="field-row" data-invalid={error ? 'true' : undefined}>
        <span className="field-row__label" id={ids.device}>
          Device
        </span>
        <div className="device-grid" role="radiogroup" aria-labelledby={ids.device} aria-describedby={error ? ids.error : undefined}>
          {devices.map(({ key, label: tile, icon: Icon }) => (
            <button key={key} type="button" role="radio" aria-checked={device === key} className="device" onClick={() => chooseDevice(key)}>
              <Icon size={24} strokeWidth={1.9} aria-hidden="true" />
              {tile}
            </button>
          ))}
        </div>
        {error && (
          <span className="field-row__error" id={ids.error}>
            <CircleAlert size={14} aria-hidden="true" />
            {error}
          </span>
        )}
      </div>

      {device === 'other' && (
        <div className="field-row">
          <label className="field-row__label" htmlFor={ids.other}>
            What is it?
          </label>
          <input
            id={ids.other}
            className="bare"
            autoComplete="off"
            enterKeyHint="next"
            maxLength={80}
            placeholder="e.g. Camera, printer, drone"
            value={otherName}
            onChange={(e) => {
              setOtherName(e.target.value);
              emit({ otherName: e.target.value });
            }}
          />
        </div>
      )}

      {def && (
        <>
          <div className="field-row">
            <label className="field-row__label" htmlFor={ids.brand}>
              Brand <span className="field-row__opt">· optional</span>
            </label>
            <input
              id={ids.brand}
              className="bare"
              autoComplete="off"
              enterKeyHint="next"
              autoCapitalize="words"
              maxLength={40}
              placeholder={brands.length ? 'Tap one below or type' : 'Type the brand'}
              value={brand}
              onChange={(e) => {
                setBrand(e.target.value);
                emit({ brand: e.target.value });
              }}
            />
            {brands.length > 0 && (
              <div className="chip-scroll" role="group" aria-label="Brands">
                {brands.map((b) => {
                  const on = brand.trim().toLowerCase() === b.toLowerCase();
                  return (
                    <button
                      key={b}
                      type="button"
                      className="pick"
                      aria-pressed={on}
                      onClick={() => {
                        const next = on ? '' : b;
                        setBrand(next);
                        emit({ brand: next });
                        if (!on) requestAnimationFrame(() => document.getElementById(ids.model)?.focus());
                      }}
                    >
                      {b}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <div className="field-row">
            <label className="field-row__label" htmlFor={ids.model}>
              Model <span className="field-row__opt">· optional</span>
            </label>
            <input
              id={ids.model}
              className="bare"
              autoComplete="off"
              enterKeyHint="next"
              maxLength={60}
              placeholder={def.modelHint}
              value={model}
              onChange={(e) => {
                setModel(e.target.value);
                emit({ model: e.target.value });
              }}
            />
          </div>
        </>
      )}
    </>
  );
}

