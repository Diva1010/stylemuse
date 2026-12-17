import { useState } from "react";
import type { Settings } from "../types";
import { LocationInput } from "./LocationInput";
import { Btn, Modal } from "./ui";

/** Small location editor: use the device location, search for a city, or type one in, and switch weather suggestions on or off. */
export function LocationSheet({ settings, onChange, onClose }: { settings: Settings; onChange: (s: Settings) => void; onClose: () => void }) {
  const [geo, setGeo] = useState<{ busy: boolean; msg: string }>({ busy: false, msg: "" });
  const weatherOn = settings.weatherEnabled !== false;

  function useCurrent() {
    if (!navigator.geolocation) return setGeo({ busy: false, msg: "This browser can't share your location. Search for a city instead." });
    setGeo({ busy: true, msg: "" });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 100) / 100;
        const lon = Math.round(pos.coords.longitude * 100) / 100;
        const label = `Current location (${lat}, ${lon})`;
        onChange({ ...settings, city: label, cityPlace: { name: "Current location", label, lat, lon } });
        setGeo({ busy: false, msg: "Using your current location for weather." });
      },
      (err) => setGeo({ busy: false, msg: err.code === 1 ? "Location permission was denied. Search for a city instead." : "Couldn't get your location. Search for a city instead." }),
      { timeout: 10000, maximumAge: 600000 },
    );
  }

  return (
    <Modal onClose={onClose}>
      <div className="space-y-4" data-testid="location-sheet">
        <div>
          <h3 className="font-display text-2xl">Your location</h3>
          <p className="text-sm text-stone-500">Used for weather-based outfit suggestions.</p>
        </div>
        <Btn variant="ghost" onClick={useCurrent} disabled={geo.busy}>
          {geo.busy ? "Finding you…" : "Use my current location"}
        </Btn>
        {geo.msg && <p className="text-xs text-stone-600">{geo.msg}</p>}
        <div>
          <label htmlFor="settings-city" className="mb-1 block text-sm font-medium text-stone-600">
            Search for a city, or type your own
          </label>
          <LocationInput id="settings-city" value={settings.city} place={settings.cityPlace} onChange={(text, place) => onChange({ ...settings, city: text, cityPlace: place ?? undefined })} placeholder="Start typing a city, e.g. Oak" />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={weatherOn} onChange={(e) => onChange({ ...settings, weatherEnabled: e.target.checked })} />
          Use my location for weather recommendations
        </label>
        <div className="flex justify-between">
          {settings.city ? (
            <Btn variant="ghost" onClick={() => onChange({ ...settings, city: "", cityPlace: undefined })}>
              Clear location
            </Btn>
          ) : (
            <span />
          )}
          <Btn onClick={onClose}>Done</Btn>
        </div>
      </div>
    </Modal>
  );
}
