import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAction, useWrite } from '../../data.ts';
import { dayTime, explain } from '../../format.ts';
import { Button, Drawer, Field, Notice, Skeleton } from '../../kit/index.ts';
import './thread.css';

/** Messages between a client and their dietitian, seen from whoever is sitting. */
export function Thread({ withPerson, name }: { withPerson: number; name: string }) {
  const query = useAction('messages', { withPerson });
  const send = useWrite('sendMessage');
  const [body, setBody] = useState('');
  const [failed, setFailed] = useState('');
  const log = useRef<HTMLUListElement>(null);
  const count = query.data?.length ?? 0;
  useEffect(() => {
    log.current?.scrollTo(0, log.current.scrollHeight);
  }, [count]);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!body.trim() || send.busy) return;
    try {
      await send.run({ to: withPerson, body });
      setBody('');
      setFailed('');
    } catch (err) {
      setFailed(explain(err));
    }
  }

  return (
    <div className="thread">
      {query.data ? (
        <ul ref={log} className="thread-log" aria-label={`Messages with ${name}`} aria-live="polite" tabIndex={0}>
          {!count && <li className="thread-empty">No messages yet. Write the first one below.</li>}
          {query.data.map((m) => (
            <li key={m.messageId} className={m.mine ? 'mine' : ''}>
              <p>{m.body}</p>
              <small>{m.mine ? 'You' : m.senderName.split(' ')[0]}, {dayTime(m.sentAt)}</small>
            </li>
          ))}
        </ul>
      ) : query.error ? (
        <Notice tone="refused" title="Messages cannot be shown">{explain(query.error)}</Notice>
      ) : (
        <Skeleton />
      )}
      {failed && <Notice tone="refused" title="Not sent">{failed}</Notice>}
      <form onSubmit={submit}>
        <Field label={`Message to ${name.split(' ')[0]}`}>
          {(a11y) => (
            <textarea {...a11y} rows={2} maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && (e.preventDefault(), void submit())} />
          )}
        </Field>
        <Button type="submit" disabled={!body.trim() || send.busy}>Send</Button>
      </form>
    </div>
  );
}

export function ThreadDrawer({ person, onClose }: { person: { id: number; name: string } | null; onClose: () => void }) {
  return (
    <Drawer open={!!person} onClose={onClose} title={person ? `Messages with ${person.name}` : 'Messages'}>
      {person && <Thread withPerson={person.id} name={person.name} />}
    </Drawer>
  );
}
