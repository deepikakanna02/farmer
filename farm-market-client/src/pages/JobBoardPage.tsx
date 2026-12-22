import { useState } from 'react';
import type { FormEvent } from 'react';
import Band from '../components/Band';
import { Badge, Button, Dialog, Empty, ErrorNote, Field, Skeletons } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ago } from '../lib/format';
import { toast } from '../lib/toast';
import { useApi } from '../lib/useApi';
import api, { errorMessage } from '../services/api';
import type { Application, Job } from '../types';

type Mine = { _id: string; status: Application['status']; jobId: { _id: string } | null };

function PostJob({ onClose, onPosted }: { onClose: () => void; onPosted: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    try {
      await api.post('/api/jobs', body);
      toast('Job posted');
      onPosted();
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'Could not post the job. Try again.'));
      setBusy(false);
    }
  };
  return (
    <Dialog title="Post a job" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field label="Job title" name="title" maxLength={120} required />
        <div className="form-row">
          <Field label="Company" name="companyName" maxLength={120} required />
          <Field label="Pay" name="salary" maxLength={80} placeholder="₹25,000 a month" required />
        </div>
        <div className="field">
          <label htmlFor="job-description">Description</label>
          <textarea id="job-description" name="description" rows={5} maxLength={3000} required />
        </div>
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" busy={busy}>Post job</Button>
      </form>
    </Dialog>
  );
}

function Applicants({ job, onClose }: { job: Job; onClose: () => void }) {
  const { data, error, reload } = useApi<Application[]>(`/api/jobs/${job._id}/applications`, 'job');
  const [busy, setBusy] = useState('');
  const mark = async (id: string, status: string) => {
    setBusy(id);
    try {
      await api.put(`/api/jobs/applications/${id}`, { status });
      reload();
    } catch (err) {
      toast(errorMessage(err, 'Could not save. Try again.'), 'bad');
    } finally {
      setBusy('');
    }
  };
  return (
    <Dialog title={`Applicants for ${job.title}`} onClose={onClose}>
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      {!data && !error && <Skeletons count={2} className="message-skeleton" />}
      {data?.length === 0 && <p className="muted">Nobody has applied yet.</p>}
      <ul className="applicants">
        {data?.map((a) => (
          <li key={a._id}>
            <div><b>{a.applicantId?.name || 'Closed account'}</b><small>{[a.applicantId?.role, a.applicantId?.contactNumber, a.applicantId?.email].filter(Boolean).join(', ')}</small></div>
            <label><span className="sr-only">Status of {a.applicantId?.name}</span>
              <select value={a.status} disabled={busy === a._id} onChange={(e) => mark(a._id, e.target.value)}>
                <option value="applied" disabled>New</option><option value="reviewed">Reviewed</option><option value="accepted">Accepted</option><option value="rejected">Declined</option>
              </select>
            </label>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

export default function JobBoardPage() {
  const { user } = useAuth();
  const jobs = useApi<Job[]>('/api/jobs');
  const mine = useApi<Mine[]>('/api/jobs/my-applications', 'job');
  const [posting, setPosting] = useState(false);
  const [open, setOpen] = useState<Job | null>(null);
  const [applying, setApplying] = useState('');
  const rep = user?.role === 'representative';

  const apply = async (job: Job) => {
    setApplying(job._id);
    try {
      await api.post(`/api/jobs/${job._id}/apply`);
      toast(`Applied for ${job.title}`);
    } catch (err) {
      toast(errorMessage(err, 'Could not apply. Try again.'), 'bad');
    } finally {
      mine.reload();
      setApplying('');
    }
  };

  return (
    <>
      <Band crop="carrot" title="Jobs" action={rep && <Button onClick={() => setPosting(true)}>Post a job</Button>}>Field work, storage and harvest jobs around the farms.</Band>
      <ErrorNote onRetry={jobs.reload}>{jobs.error}</ErrorNote>
      {!jobs.data && !jobs.error && <Skeletons className="stack-list" />}
      {jobs.data?.length === 0 && <Empty title="No jobs right now">{rep ? 'Post one and farmers and buyers can apply.' : 'New jobs show up here.'}</Empty>}
      <ul className="jobs">
        {jobs.data?.map((job) => {
          const application = mine.data?.find((a) => a.jobId?._id === job._id);
          return (
            <li key={job._id}>
              <div>
                <h2>{job.title}</h2>
                <p className="muted">{job.companyName}, posted {ago(job.createdAt)}</p>
                <p>{job.description}</p>
              </div>
              <div className="job-end">
                <b>{job.salary}</b>
                {!rep && (application
                  ? <Badge status={application.status}>{({ applied: 'Applied', reviewed: 'Being reviewed', accepted: 'Accepted', rejected: 'Declined' })[application.status]}</Badge>
                  : <Button small busy={applying === job._id} onClick={() => apply(job)}>Apply</Button>)}
                {rep && job.createdBy?._id === user?._id && <Button small look="plain" onClick={() => setOpen(job)}>Applicants</Button>}
              </div>
            </li>
          );
        })}
      </ul>
      {posting && <PostJob onClose={() => setPosting(false)} onPosted={jobs.reload} />}
      {open && <Applicants job={open} onClose={() => setOpen(null)} />}
    </>
  );
}
