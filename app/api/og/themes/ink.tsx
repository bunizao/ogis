import { fitFontSize, Img, loadFontsourceFamily } from './shared';
import type { ThemeProps, ThemeFont, ThemeDefinition, ThemeContext } from './types';

function loadFonts(_context: ThemeContext): Promise<ThemeFont[]> {
  return loadFontsourceFamily('instrument-sans', 'Instrument Sans', [{ weight: 400 }, { weight: 500 }, { weight: 600 }]);
}

// Ink on white, the way a product's own pages look: a white sheet set in a
// pale tray, the mark and name at the top, the headline and one line of
// context at the foot. Nothing decorative; the accent only marks the tag.
const TRAY = '#f4f4f5';
const SHEET = '#ffffff';
const INK = '#0a0a0a';
const MUTED = '#71717a';
const HAIRLINE = 'rgba(10, 10, 10, 0.08)';
const MARGIN = 24;
const SHEET_WIDTH = 1200 - MARGIN * 2;
const SHEET_HEIGHT = 630 - MARGIN * 2;
const COVER = 342;
const ICON = 30;

function render(props: ThemeProps, _context: ThemeContext): React.ReactElement {
  const { title, site, excerpt, tag, imageSrc, iconSrc } = props;
  const textWidth = imageSrc ? 640 : 960;

  const titleSize = imageSrc
    ? fitFontSize(title, [
        [14, 76],
        [28, 62],
        [48, 52],
        [Infinity, 44],
      ])
    : fitFontSize(title, [
        [16, 96],
        [30, 78],
        [52, 64],
        [Infinity, 54],
      ]);

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        position: 'relative',
        fontFamily: '"Instrument Sans", sans-serif',
        color: INK,
        background: TRAY,
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: MARGIN,
          left: MARGIN,
          width: SHEET_WIDTH,
          height: SHEET_HEIGHT,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '52px 64px 60px',
          borderRadius: 20,
          background: SHEET,
          boxShadow: `0 0 0 1px ${HAIRLINE}, 0 1px 2px rgba(10, 10, 10, 0.04), 0 8px 24px rgba(10, 10, 10, 0.04)`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: imageSrc ? textWidth : '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* Sized to the name and set on its baseline, not centred on the line. */}
            {iconSrc ? <Img src={iconSrc} width={ICON} height={ICON} style={{ transform: 'translateY(-5px)' }} /> : null}
            <span style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.02em' }}>{site}</span>
          </div>
          {tag && !imageSrc ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                height: 40,
                padding: '0 18px',
                borderRadius: 999,
                background: TRAY,
                fontSize: 20,
                fontWeight: 500,
                color: '#3f3f46',
              }}
            >
              {props.accent ? <div style={{ display: 'flex', width: 8, height: 8, borderRadius: 8, background: props.accent }} /> : null}
              {tag}
            </div>
          ) : null}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', width: textWidth }}>
          {tag && imageSrc ? (
            <span style={{ marginBottom: 18, fontSize: 22, fontWeight: 500, color: props.accent ?? MUTED }}>{tag}</span>
          ) : null}
          <div
            style={{
              display: 'block',
              textWrap: 'pretty',
              lineClamp: 2,
              fontSize: titleSize,
              fontWeight: 600,
              lineHeight: 1.04,
              letterSpacing: '-0.03em',
            }}
          >
            {title}
          </div>
          {excerpt ? (
            <div
              style={{
                display: 'block',
                textWrap: 'pretty',
                lineClamp: 2,
                maxWidth: imageSrc ? textWidth : 880,
                marginTop: 22,
                fontSize: 26,
                lineHeight: 1.45,
                color: MUTED,
              }}
            >
              {excerpt}
            </div>
          ) : null}
        </div>

        {imageSrc ? (
          <div
            style={{
              position: 'absolute',
              top: 52,
              right: 52,
              width: COVER,
              height: SHEET_HEIGHT - 104,
              display: 'flex',
              borderRadius: 12,
              overflow: 'hidden',
              boxShadow: `0 0 0 1px ${HAIRLINE}`,
            }}
          >
            <Img src={imageSrc} width={COVER} height={SHEET_HEIGHT - 104} style={{ objectFit: 'cover' }} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

export const inkTheme: ThemeDefinition = {
  loadFonts,
  render,
  fontFamily: '"Instrument Sans", sans-serif',
};
