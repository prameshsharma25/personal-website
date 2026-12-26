export type ToolPreviewFeatureSymbolName =
  | 'search'
  | 'model'
  | 'context'
  | 'cell'
  | 'orbit'
  | 'network';

export default function ToolPreviewFeatureSymbol({
  name,
}: {
  name: ToolPreviewFeatureSymbolName;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      {name === 'search' && (
        <>
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m15.3 15.3 5 5M10.5 7.5v6M7.5 10.5h6" />
        </>
      )}
      {name === 'model' && (
        <>
          <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
          <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
        </>
      )}
      {name === 'context' && (
        <>
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z" />
          <path d="M4 5.5V21m4-13h8m-8 4h8" />
        </>
      )}
      {name === 'cell' && (
        <>
          <path d="M19.8 8.2c1.6 4.1-.2 9.1-4.2 11.4-4.2 2.4-9.6.7-11.3-3.6C2.2 11.4 4.7 5.7 9 4.1c4.2-1.7 9.1.5 10.8 4.1Z" />
          <circle cx="12" cy="12" r="3.2" />
          <circle cx="7.6" cy="9.1" r=".7" />
          <circle cx="15.9" cy="15.8" r=".65" />
        </>
      )}
      {name === 'orbit' && (
        <>
          <ellipse
            cx="12"
            cy="12"
            rx="8.5"
            ry="4.2"
            transform="rotate(-35 12 12)"
          />
          <circle cx="12" cy="12" r="1.7" />
          <circle cx="19.1" cy="8" r="1.2" />
        </>
      )}
      {name === 'network' && (
        <>
          <path d="m7 8.5 3.5 2.3m3 0L17 8.5m-6 4.1-2.8 3.1m5.6-3.1 2.8 3.1" />
          <circle cx="5.5" cy="7.5" r="2" />
          <circle cx="18.5" cy="7.5" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="7" cy="18" r="2" />
          <circle cx="17" cy="18" r="2" />
        </>
      )}
    </svg>
  );
}
