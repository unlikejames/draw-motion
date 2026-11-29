/** The kind line under the prompt box. A line that Try again can help with comes with a button that sends the same ask. */
export function ErrorLine({ line, retry, onRetry }: { line: string; retry: boolean; onRetry: () => void }) {
  return (
    <p className="dm-describe__line" role="alert">
      {line}
      {retry ? (
        <>
          {' '}
          <button type="button" className="dm-describe__retry" onClick={onRetry}>
            Try again
          </button>
        </>
      ) : null}
    </p>
  )
}
