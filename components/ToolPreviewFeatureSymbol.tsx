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
          <path d="M19.1 8.2c1.5 3.6.2 8-3.3 10.3-3.7 2.4-8.7 1.6-10.9-2-2.3-3.7-.9-8.8 2.8-11 3.5-2.1 8.5-1 11.4 2.7Z" />
          <circle cx="10.5" cy="12.7" r="3.7" fill="currentColor" fillOpacity=".22" />
          <circle cx="10.5" cy="12.7" r=".9" fill="currentColor" />
          <path d="M15.1 8.8c.9-.7 2.2-.6 2.8.3.6.8.3 2-.5 2.6-.9.6-2.1.4-2.7-.4-.6-.8-.4-1.9.4-2.5Z" />
          <path d="m15.5 9.7.8.5-.4.7.8.5" />
          <circle cx="7.1" cy="16" r=".8" />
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
