import { useEffect, useMemo, useRef, useState } from 'react';
import { QUEUE_EXIT_ANIMATION_MS } from '../constants/queueExitAnimations.js';

const DRAG_THRESHOLD_PX = 8;
const AUTO_SCROLL_EDGE_PX = 40;
const AUTO_SCROLL_STEP_PX = 14;

function moveItem(list, fromIndex, toIndex) {
  const next = [...list];
  const [item] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return next;
}

export default function QueuePanel({
  queue,
  currentIndex,
  exitingIndex,
  exitAnimation,
  onRemove,
  onReorder,
  onExitAnimationComplete,
}) {
  const exitHandledRef = useRef(false);
  const listRef = useRef(null);
  const dragRef = useRef(null);
  const onReorderRef = useRef(onReorder);
  const [dragFrom, setDragFrom] = useState(null);
  const [dragTo, setDragTo] = useState(null);

  onReorderRef.current = onReorder;

  const isDragging = dragFrom !== null;
  const canReorder = queue.length > 1 && exitingIndex === null;

  const onCompleteRef = useRef(onExitAnimationComplete);
  onCompleteRef.current = onExitAnimationComplete;

  const displayItems = useMemo(() => {
    const items = queue.map((track, index) => ({ track, index }));
    if (dragFrom === null || dragTo === null || dragFrom === dragTo) return items;
    return moveItem(items, dragFrom, dragTo);
  }, [queue, dragFrom, dragTo]);

  useEffect(() => {
    if (exitingIndex === null || exitAnimation === 'none') return undefined;

    exitHandledRef.current = false;
    const timer = window.setTimeout(() => {
      if (!exitHandledRef.current) {
        exitHandledRef.current = true;
        onCompleteRef.current();
      }
    }, QUEUE_EXIT_ANIMATION_MS);

    return () => window.clearTimeout(timer);
  }, [exitingIndex, exitAnimation]);

  useEffect(() => () => {
    const drag = dragRef.current;
    if (!drag) return;
    window.removeEventListener('pointermove', drag.onMove);
    window.removeEventListener('pointerup', drag.onUp);
    window.removeEventListener('pointercancel', drag.onUp);
  }, []);

  const stopDrag = (event) => {
    const drag = dragRef.current;
    if (!drag || (event && event.pointerId !== drag.pointerId)) return;

    window.removeEventListener('pointermove', drag.onMove);
    window.removeEventListener('pointerup', drag.onUp);
    window.removeEventListener('pointercancel', drag.onUp);

    const fromIndex = drag.fromIndex;
    const toIndex = drag.toIndex;
    const didMove = drag.active && toIndex !== fromIndex;

    dragRef.current = null;
    setDragFrom(null);
    setDragTo(null);

    if (didMove) {
      onReorderRef.current(fromIndex, toIndex);
    }
  };

  const handleGripPointerDown = (event, index) => {
    if (!canReorder || event.button !== 0) return;
    if (currentIndex >= 0 && index <= currentIndex) return;

    event.preventDefault();
    event.stopPropagation();

    const minIndex = currentIndex >= 0 ? currentIndex + 1 : 0;

    const onMove = (moveEvent) => {
      const drag = dragRef.current;
      if (!drag || moveEvent.pointerId !== drag.pointerId) return;

      if (!drag.active) {
        if (Math.abs(moveEvent.clientY - drag.startY) < DRAG_THRESHOLD_PX) return;
        drag.active = true;
      }

      const list = listRef.current;
      if (!list) return;

      const rows = [...list.querySelectorAll('.queue__item')];
      if (!rows.length) return;

      let nextIndex = rows.length - 1;
      for (let i = 0; i < rows.length; i += 1) {
        const rect = rows[i].getBoundingClientRect();
        if (moveEvent.clientY < rect.top + rect.height / 2) {
          nextIndex = i;
          break;
        }
      }

      nextIndex = Math.max(minIndex, nextIndex);
      drag.toIndex = nextIndex;
      setDragFrom(drag.fromIndex);
      setDragTo(nextIndex);

      const listRect = list.getBoundingClientRect();
      if (moveEvent.clientY < listRect.top + AUTO_SCROLL_EDGE_PX) {
        list.scrollTop -= AUTO_SCROLL_STEP_PX;
      } else if (moveEvent.clientY > listRect.bottom - AUTO_SCROLL_EDGE_PX) {
        list.scrollTop += AUTO_SCROLL_STEP_PX;
      }
    };

    const onUp = (upEvent) => stopDrag(upEvent);

    dragRef.current = {
      pointerId: event.pointerId,
      fromIndex: index,
      toIndex: index,
      startY: event.clientY,
      active: false,
      onMove,
      onUp,
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <section className="queue panel">
      <h2 className="panel__title">Queue ({queue.length})</h2>
      <ul ref={listRef} className={`queue__list ${isDragging ? 'queue__list--dragging' : ''}`}>
        {queue.length === 0 ? (
          <li className="queue__empty">No songs queued — tap an album or song to add.</li>
        ) : (
          displayItems.map(({ track, index }, displayIndex) => {
            const isActive = index === currentIndex;
            const isExiting = index === exitingIndex;
            const canDrag = canReorder && !isExiting && (currentIndex < 0 || index > currentIndex);
            const isDragItem = isDragging && index === dragFrom;
            const exitClass =
              isExiting && exitAnimation !== 'none' ? `queue__item--exiting-${exitAnimation}` : '';

            return (
              <li
                key={`${track.id}-${index}`}
                className={`queue__item ${isActive ? 'queue__item--active' : ''} ${isDragItem ? 'queue__item--dragging' : ''} ${exitClass}`.trim()}
              >
                {isExiting && exitAnimation === 'confetti' && (
                  <div className="queue__confetti" aria-hidden="true">
                    {['#ff6b9d', '#4cc9f0', '#f5e6c8', '#2a9d8f', '#ffd166', '#c41e3a'].map(
                      (color, pieceIndex) => (
                        <span
                          key={color}
                          className={`queue__confetti-piece queue__confetti-piece--${pieceIndex + 1}`}
                          style={{ backgroundColor: `var(--confetti-${pieceIndex + 1})` }}
                        />
                      ),
                    )}
                  </div>
                )}
                {canDrag ? (
                  <button
                    type="button"
                    className="queue__grip"
                    aria-label={`Reorder ${track.title}`}
                    onPointerDown={(pointerEvent) => handleGripPointerDown(pointerEvent, index)}
                  >
                    ⋮⋮
                  </button>
                ) : (
                  <span className="queue__grip queue__grip--spacer" aria-hidden="true" />
                )}
                <span className="queue__number">{displayIndex + 1}</span>
                <span className="queue__info">
                  <span className="queue__title">{track.title}</span>
                  <span className="queue__meta">{track.artist}</span>
                </span>
                <button
                  type="button"
                  className="queue__remove"
                  onClick={() => onRemove(index)}
                  disabled={isExiting || isDragging}
                  aria-label={`Remove ${track.title}`}
                >
                  ✕
                </button>
              </li>
            );
          })
        )}
      </ul>
    </section>
  );
}
