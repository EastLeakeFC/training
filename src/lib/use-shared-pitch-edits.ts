import { useEffect, useMemo, useState } from "react";
import {
  PITCH_CHANGE_EVENT,
  collectPitchEdits,
  pitchBases,
  pitchKeyFromStorage,
} from "@/lib/pitch";
import {
  comparePitchEdits,
  sharedEditsFor,
  type PitchComparison,
  type PitchEdits,
} from "@/lib/pitch-share";
import { lookupDrill } from "@/lib/session-store";

/**
 * React wiring for pitch edits in a shared session link. The logic lives in
 * `sharedEditsFor` and `comparePitchEdits` (pitch-share.ts), which are tested.
 */

/** Pitch edits in the link (`p=`), kept only for pitches of drills in the shared session. */
export function useSharedEdits(param: string | undefined, slugs: string[]): PitchEdits {
  const key = slugs.join(",");
  return useMemo(
    () => sharedEditsFor(param, pitchBases(key ? key.split(",") : []).keys()),
    [param, key],
  );
}

const NO_COMPARISON: PitchComparison = { differs: false, editedNames: [], overwrites: [] };

/**
 * How the link's pitch edits compare with this device's own. Read after
 * mount (and on any pitch change) because saved pitches live in the browser.
 */
export function usePitchComparison(edits: PitchEdits, slugs: string[]): PitchComparison {
  const [state, setState] = useState(NO_COMPARISON);
  const key = slugs.join(",");
  useEffect(() => {
    const compare = () => {
      const list = key ? key.split(",") : [];
      setState(
        comparePitchEdits({
          edits,
          bases: pitchBases(list),
          local: collectPitchEdits(list),
          nameOf: (slug) => lookupDrill(slug)?.name ?? slug,
        }),
      );
    };
    compare();
    const onStorage = (event: StorageEvent) => {
      if (pitchKeyFromStorage(event.key)) compare();
    };
    window.addEventListener(PITCH_CHANGE_EVENT, compare);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(PITCH_CHANGE_EVENT, compare);
      window.removeEventListener("storage", onStorage);
    };
  }, [edits, key]);
  return state;
}
