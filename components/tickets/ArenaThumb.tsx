/**
 * Listing thumbnail: the whole arena in miniature with this section lit.
 *
 * Ticketmaster shows a view-from-seat photo here. There are no photos in a
 * prototype, and a mini-map answers the question the photo is standing in for —
 * "where is this, relative to the stage?" — without making anyone translate a
 * section number back onto the big map.
 *
 * Memoised per section, so the dozens of thumbnails in the list don't redraw
 * every time the live market ticks.
 */

import { memo } from "react";
import { ARENA, STAGE, allSections } from "../../lib/seatMapModel";

function ArenaThumb({ sectionId }: { sectionId: string }) {
  return (
    <svg
      className="thumb"
      viewBox={`0 0 ${ARENA.width} ${ARENA.height}`}
      aria-hidden="true"
      focusable="false"
    >
      <path d={STAGE.path} fill="#f4f4f4" />
      {allSections().map((s) => (
        <path key={s.id} d={s.path} fill={s.id === sectionId ? "#4f8cff" : "#3a4048"} />
      ))}
    </svg>
  );
}

export default memo(ArenaThumb);
