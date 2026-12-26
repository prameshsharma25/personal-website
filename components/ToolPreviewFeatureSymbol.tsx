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
          <path d="M7 3c0 4 10 4 10 9s-10 5-10 9M17 3c0 4-10 4-10 9s10 5 10 9" />
          <path d="M8 5.5h8m-7 4h6m-6 5h6m-7 4h8" />
        </>
      )}
      {name === 'orbit' && (
        <>
          <circle cx="12" cy="12" r="8" />
          <path d="M4 12h16M12 4c2 2.1 3 4.7 3 8s-1 5.9-3 8m0-16c-2 2.1-3 4.7-3 8s1 5.9 3 8" />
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
