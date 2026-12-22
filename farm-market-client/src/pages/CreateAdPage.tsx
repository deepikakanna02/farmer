import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ImagePlus, X } from 'lucide-react';
import Band from '../components/Band';
import { Button, CropTile, ErrorNote, Field } from '../components/ui';
import { cropLook } from '../lib/crops';
import { kg, money } from '../lib/format';
import { toast } from '../lib/toast';
import api, { errorMessage } from '../services/api';

const EMPTY = { cropName: '', quantity: '', pricePerKg: '', harvestTime: '', village: '', district: '', state: '', description: '' };
const MAX_PHOTO = 5 * 1024 * 1024;

export default function CreateAdPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const previews = useMemo(() => photos.map((p) => URL.createObjectURL(p)), [photos]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  const bind = (name: keyof typeof EMPTY) => ({
    name, required: true, value: form[name],
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [name]: e.target.value })),
  });
  const addPhotos = (files: FileList | null) => {
    const added = [...(files || [])];
    if (added.some((f) => f.size > MAX_PHOTO)) { setError('Each photo can be up to 5 MB'); return; }
    if (photos.length + added.length > 4) { setError('You can add up to 4 photos'); return; }
    setError('');
    setPhotos([...photos, ...added]);
  };
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body = new FormData();
      Object.entries(form).forEach(([key, value]) => body.append(key, value));
      photos.forEach((photo) => body.append('images', photo));
      const { data } = await api.post('/api/ads', body);
      toast('Listing posted. A representative will check it soon.');
      navigate(`/ads/${data.data._id}`, { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Could not post the listing. Try again.'));
      setBusy(false);
    }
  };

  return (
    <>
      <Band title="List a crop" crop={cropLook(form.cropName).star || 'capsicum'}>A representative checks it before buyers can see it.</Band>
      <div className="create">
        <form className="form panel" onSubmit={onSubmit}>
          <Field label="Crop" maxLength={80} placeholder="Basmati rice" {...bind('cropName')} />
          <div className="form-row">
            <Field label="Quantity" type="number" min="1" step="any" suffix="kg" {...bind('quantity')} />
            <Field label="Price per kg" type="number" min="0.01" step="0.01" suffix="₹" {...bind('pricePerKg')} />
            <Field label="Harvest date" type="date" {...bind('harvestTime')} />
          </div>
          <div className="form-row">
            <Field label="Village" maxLength={80} {...bind('village')} />
            <Field label="District" maxLength={80} {...bind('district')} />
            <Field label="State" maxLength={80} autoComplete="address-level1" {...bind('state')} />
          </div>
          <div className="field">
            <label htmlFor="description">Description</label>
            <textarea id="description" rows={4} maxLength={2000} aria-describedby="description-hint" {...bind('description')} />
            <small id="description-hint">Variety, grade, size and how it is packed</small>
          </div>
          <div className="field">
            <span id="photos-label">Photos (optional)</span>
            <div className="photos">
              {previews.map((url, i) => (
                <span key={url}><img src={url} alt={`Photo ${i + 1}`} /><button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos(photos.filter((_, n) => n !== i))}><X size={14} /></button></span>
              ))}
              {photos.length < 4 && (
                <label className="add-photo"><ImagePlus size={20} aria-hidden="true" />Add photo
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple aria-describedby="photos-hint" onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
                </label>
              )}
            </div>
            <small id="photos-hint">Up to 4, JPEG, PNG or WebP, 5 MB each</small>
          </div>
          <ErrorNote>{error}</ErrorNote>
          <Button type="submit" busy={busy}>Post listing</Button>
        </form>

        <aside aria-hidden="true">
          <p className="muted">How buyers will see it</p>
          <div className="listing"><div className="lift-face">
            <span className="listing-picture">{previews[0] ? <img className="crop-picture" src={previews[0]} alt="" /> : <CropTile ad={{ cropName: form.cropName || 'Crop' }} />}</span>
            <span className="listing-text">
              <span className="listing-top"><b>{form.cropName || 'Your crop'}</b><span className="price">{money(Number(form.pricePerKg) || 0)}<small>/kg</small></span></span>
              <span>{[form.village, form.state].filter(Boolean).join(', ') || 'Village, State'}</span>
              <span className="listing-end">{kg(Number(form.quantity) || 0)} left</span>
            </span>
          </div></div>
        </aside>
      </div>
    </>
  );
}
