// 메일 대기열 — statement_send에 넣어 둔 줄을 하나씩 보냅니다 (S-15, 12/23)
//   queued → sending → sent · failed. 잠깐 막힌 오류는 1분 · 5분 · 30분 뒤 다시 보내고, 네 번 모두 안 되면 failed로 두어 사람이 보게 합니다.
//   서버가 보내는 도중에 꺼지면 10분 뒤 다른 작업자가 이어받습니다. 같은 key를 넘기므로 발송 서비스가 두 번째 요청을 걸러 줍니다.
//   서버를 여러 대 띄워도 `for update skip locked`로 한 줄은 한 곳에서만 잡습니다.
const WAIT_MIN = [1, 5, 30];

export function createOutbox({ db, mail, build }) {
  const claim = async () => (await db.query(`update statement_send set status='sending', attempt=attempt+1, updated_at=now() where id = (
      select id from statement_send where (status='queued' and next_try_at <= now()) or (status='sending' and updated_at < now() - interval '10 minutes')
      order by next_try_at, id limit 1 for update skip locked) returning *`))[0];
  async function one(job) {
    let r;
    try {
      const m = await build(job);
      if (m.stop) r = { ok: false, error: m.stop };
      else { if (m.to !== job.to_email) await db.query('update statement_send set to_email=$2 where id=$1', [job.id, m.to]); r = await mail.send({ ...m, key: `statement-send-${job.id}` }); }
    } catch (e) { r = { ok: false, retry: true, error: '메일을 만들거나 보내지 못했습니다' }; console.error('statement_send', job.id, e); }
    if (r.ok) return db.query("update statement_send set status='sent', provider_msg_id=$2, error=null, sent_at=now(), updated_at=now() where id=$1", [job.id, r.id || null]);
    if (r.retry && job.attempt <= WAIT_MIN.length) return db.query("update statement_send set status='queued', error=$2, next_try_at=now() + make_interval(mins => $3), updated_at=now() where id=$1", [job.id, r.error || null, WAIT_MIN[job.attempt - 1]]);
    return db.query("update statement_send set status='failed', error=$2, updated_at=now() where id=$1", [job.id, r.error || '보내지 못했습니다']);
  }
  let busy = null;
  /** 지금 보낼 수 있는 것을 모두 보냅니다. 겹쳐 불러도 이 서버 안에서는 한 번만 돕니다 */
  async function drain(max = 500) { let n = 0; for (let job; n < max && (job = await claim()); n += 1) await one(job); return n; }
  return { drain: (max) => (busy ||= drain(max).finally(() => { busy = null; })) };
}
