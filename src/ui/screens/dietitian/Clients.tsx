import { Skeleton } from '../../kit/index.ts';
import { useAction } from '../../data.ts';
import { href } from '../../router.ts';

export default function Clients() {
  const { data } = useAction('clients', {});
  if (!data) return <Skeleton />;
  return (
    <div className="page">
      <h1>Clients</h1>
      <ul className="plain-list">
        {data.map((c) => (
          <li key={c.clientId}>
            <a href={href('dietitian', 'clients', c.clientId)}>{c.name}</a>
            <span>{c.filled} of {c.slots} plates planned this week</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
