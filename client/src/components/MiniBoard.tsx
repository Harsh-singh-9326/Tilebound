import React from 'react';
import { getTileSliceMetrics, type GridSize } from '@royal-puzzle/shared';

interface Props {
  board: number[];
  size: GridSize;
  imageUrl: string;
  completed?: boolean;
  maxWidth?: number;
}

/**
 * Compact live board preview displaying an opponent's or teammate's ACTUAL real-time tile state.
 */
export const MiniBoard: React.FC<Props> = ({
  board,
  size,
  imageUrl,
  completed = false,
  maxWidth = 148,
}) => {
  const tilePct = 100 / size;

  return (
    <div
      style={{
        width: '100%',
        maxWidth,
        aspectRatio: '1 / 1',
        position: 'relative',
        background: '#0e0a0c',
        border: completed ? '3px solid #6bd17e' : '2px solid var(--rp-gold-dark)',
        overflow: 'hidden',
      }}
    >
      {board.map((tileVal, idx) => {
        if (tileVal === 0 && !completed) return null;
        const curRow = Math.floor(idx / size);
        const curCol = idx % size;
        const slice = getTileSliceMetrics(tileVal, size);

        return (
          <div
            key={tileVal === 0 ? 'empty-solved' : tileVal}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: `${tilePct}%`,
              height: `${tilePct}%`,
              transform: `translate3d(${curCol * 100}%, ${curRow * 100}%, 0)`,
              transition: 'transform 130ms ease-out',
              padding: completed ? 0 : 1,
            }}
          >
            <div
              style={{
                width: '100%',
                height: '100%',
                backgroundImage: `url(${imageUrl})`,
                backgroundSize: `${slice.bgSizePct}% ${slice.bgSizePct}%`,
                backgroundPosition: `${slice.bgPosXPct}% ${slice.bgPosYPct}%`,
                border: completed ? 'none' : '1px solid rgba(245,211,126,0.2)',
              }}
            />
          </div>
        );
      })}
    </div>
  );
};
