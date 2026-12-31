import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { AlertTriangle, Cpu } from 'lucide-react';
import { ImageUploadGallery } from '../../components/common/ImageUploadGallery';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Select } from '../../components/ui/Input';
import { INDUSTRIAL_CATEGORIES, NAGPUR_DEFAULT_COORDS, URGENCY_LEVELS } from '../../constants';
import { emergencyApi, searchApi } from '../../services/api';
import { createIdempotencyKey } from '../../utils/formatters';

const emergencyCreateSchema = z.object({
  title: z.string().trim().min(3, 'Title is required').max(200),
  partName: z.string().trim().min(2, 'Part name is required').max(160),
  partNumber: z.string().trim().max(80).optional(),
  manufacturer: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  machineModel: z.string().trim().max(120).optional(),
  requiredQuantity: z.coerce.number().int().min(1, 'At least 1 unit required'),
  urgency: z.enum(Object.values(URGENCY_LEVELS)),
  maxDeliveryHours: z.coerce.number().min(0.25).max(720),
  downtimeCostPerHour: z.coerce.number().min(0).default(0),
  baselineProcurementHours: z.coerce.number().min(0).default(24),
  elapsedDowntimeHours: z.coerce.number().min(0).default(0),
  estimatedRepairHours: z.coerce.number().min(0).default(2),
  longitude: z.coerce.number().min(-180).max(180),
  latitude: z.coerce.number().min(-90).max(90),
  description: z.string().trim().max(2000).optional(),
});

export function CreateEmergencyPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const submissionKeyRef = useRef(createIdempotencyKey('sos-create'));

  const [aiPrompt, setAiPrompt] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  const initialPartName = searchParams.get('partName') || '';
  const initialPartNumber = searchParams.get('partNumber') || '';

  const [form, setForm] = useState({
    title: initialPartName ? `Emergency: ${initialPartName}` : '',
    partName: initialPartName,
    partNumber: initialPartNumber,
    manufacturer: searchParams.get('manufacturer') || '',
    category: searchParams.get('category') || 'BEARINGS',
    machineModel: '',
    requiredQuantity: Number(searchParams.get('quantity') || 1),
    urgency: URGENCY_LEVELS.CRITICAL,
    maxDeliveryHours: 3,
    downtimeCostPerHour: 45000,
    baselineProcurementHours: 24,
    elapsedDowntimeHours: 1,
    estimatedRepairHours: 2,
    longitude: NAGPUR_DEFAULT_COORDS.longitude,
    latitude: NAGPUR_DEFAULT_COORDS.latitude,
    description: '',
  });
  const [images, setImages] = useState([]);
  const [uploadingImages, setUploadingImages] = useState(false);

  const handleAiPrefill = async () => {
    if (!aiPrompt.trim()) return;
    setExtracting(true);
    try {
      const { data } = await searchApi.extractRequirement(aiPrompt.trim());
      const ext = data?.extracted || {};
      setForm((prev) => ({
        ...prev,
        title: ext.partName ? `Emergency: ${ext.partName}` : prev.title,
        partName: ext.partName || prev.partName,
        partNumber: ext.partNumber || prev.partNumber,
        manufacturer: ext.manufacturer || prev.manufacturer,
        category: ext.category || prev.category,
        machineModel: ext.machineModel || prev.machineModel,
        requiredQuantity: ext.quantity || prev.requiredQuantity,
        urgency: ext.urgency || prev.urgency,
        maxDeliveryHours: ext.maxDeliveryHours || prev.maxDeliveryHours,
        description: aiPrompt.trim(),
      }));
      toast.success('Form pre-filled from maintenance prompt');
    } catch (err) {
      toast.error(err.message || 'Extraction failed');
    } finally {
      setExtracting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const parsed = emergencyCreateSchema.safeParse(form);
    if (!parsed.success) {
      const nextErrs = {};
      for (const issue of parsed.error.issues) {
        nextErrs[issue.path[0]] = issue.message;
      }
      setErrors(nextErrs);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const d = parsed.data;
      const { data } = await emergencyApi.createRequest(
        {
          title: d.title,
          description: d.description,
          partName: d.partName,
          partNumber: d.partNumber || undefined,
          manufacturer: d.manufacturer || undefined,
          category: d.category || undefined,
          machineModel: d.machineModel || undefined,
          requiredQuantity: d.requiredQuantity,
          urgency: d.urgency,
          maxDeliveryHours: d.maxDeliveryHours,
          downtimeCostPerHour: d.downtimeCostPerHour,
          baselineProcurementHours: d.baselineProcurementHours,
          elapsedDowntimeHours: d.elapsedDowntimeHours,
          estimatedRepairHours: d.estimatedRepairHours,
          coordinates: {
            longitude: d.longitude,
            latitude: d.latitude,
          },
          ...(images.length > 0 ? { images } : {}),
        },
        submissionKeyRef.current
      );

      toast.success(
        `SOS ${data.request.requestCode} broadcast! ${data.discoveredMatches?.length || 0} candidate listing(s) discovered.`
      );
      navigate(`/app/emergency/${data.request._id}`);
    } catch (err) {
      toast.error(err.message || 'Failed to create emergency request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Badge tone="emergency">BROADCAST EMERGENCY SOS</Badge>
        <h1 className="mt-2 font-display text-2xl font-bold">
          Trigger Urgent Spare-Part Procurement
        </h1>
        <p className="mt-1 text-sm text-(--ug-text-muted)">
          Automatically discovers nearby matching suppliers and alerts their operations rooms in
          real time.
        </p>
      </div>

      <Card className="space-y-3 border-(--ug-accent)/40">
        <label
          htmlFor="sos-ai-prompt"
          className="font-mono text-xs uppercase text-(--ug-accent)"
        >
          Optional AI / Deterministic Pre-fill
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="sos-ai-prompt"
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder="e.g., CNC Lathe L-300 spindle down, need 2 SKF 6205-2Z bearings within 3 hours at MIDC Hingna"
            className="flex-1 border border-(--ug-border) bg-(--ug-bg) px-3 py-2 text-sm"
          />
          <Button type="button" variant="outline" onClick={handleAiPrefill} loading={extracting}>
            <Cpu className="h-4 w-4" />
            Pre-fill Fields
          </Button>
        </div>
      </Card>

      <Card>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Incident / Request Title"
              className="sm:col-span-2"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              error={errors.title}
              placeholder="CNC Spindle Bearing Breakdown — Line 2"
            />
            <Input
              label="Required Part Name"
              value={form.partName}
              onChange={(e) => setForm({ ...form, partName: e.target.value })}
              error={errors.partName}
              placeholder="Deep Groove Ball Bearing 6205-2Z"
            />
            <Input
              label="Part Number"
              mono
              value={form.partNumber}
              onChange={(e) => setForm({ ...form, partNumber: e.target.value })}
              placeholder="SKF-6205-2Z"
            />
            <Input
              label="Manufacturer"
              value={form.manufacturer}
              onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
              placeholder="SKF"
            />
            <Select
              label="Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {INDUSTRIAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <Input
              label="Machine Model"
              value={form.machineModel}
              onChange={(e) => setForm({ ...form, machineModel: e.target.value })}
              placeholder="CNC Lathe L-300"
            />
            <Input
              label="Required Quantity"
              type="number"
              min="1"
              mono
              value={form.requiredQuantity}
              onChange={(e) => setForm({ ...form, requiredQuantity: e.target.value })}
              error={errors.requiredQuantity}
            />
            <Select
              label="Urgency Level"
              value={form.urgency}
              onChange={(e) => setForm({ ...form, urgency: e.target.value })}
              options={Object.values(URGENCY_LEVELS).map((u) => ({ value: u, label: u }))}
            />
            <Input
              label="Max Delivery Window (Hours)"
              type="number"
              min="0.25"
              step="0.25"
              mono
              value={form.maxDeliveryHours}
              onChange={(e) => setForm({ ...form, maxDeliveryHours: e.target.value })}
              error={errors.maxDeliveryHours}
            />
            <Input
              label="Hourly Downtime Cost (INR/hr)"
              type="number"
              min="0"
              mono
              value={form.downtimeCostPerHour}
              onChange={(e) => setForm({ ...form, downtimeCostPerHour: e.target.value })}
            />
            <Input
              label="Baseline Procurement Time (Hours)"
              type="number"
              min="0"
              step="0.5"
              mono
              value={form.baselineProcurementHours}
              onChange={(e) => setForm({ ...form, baselineProcurementHours: e.target.value })}
            />
            <Input
              label="Factory Longitude"
              type="number"
              step="0.0001"
              mono
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: e.target.value })}
            />
            <Input
              label="Factory Latitude"
              type="number"
              step="0.0001"
              mono
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: e.target.value })}
            />
          </div>

          <div>
            <label
              htmlFor="sos-desc"
              className="block text-xs font-medium uppercase tracking-wider text-(--ug-text-muted)"
            >
              Operational Context / Access Notes
            </label>
            <textarea
              id="sos-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1.5 w-full border border-(--ug-border) bg-(--ug-bg) p-3 text-sm"
              placeholder="Gate entry details, mounting notes, or urgency context..."
            />
          </div>

          <div className="border-t border-(--ug-border) pt-4">
            <ImageUploadGallery
              images={images}
              onChange={setImages}
              onUploadingChange={setUploadingImages}
              category="DAMAGED_MACHINERY"
              maxImages={4}
              label="Damaged Machinery / Broken Part Photos (Optional)"
              hint="Upload JPEG, PNG, or WebP photos (max 5 MB each) to help suppliers verify compatibility."
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-(--ug-border) pt-4">
            <Button variant="ghost" onClick={() => navigate('/app/emergency')}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="emergency"
              size="lg"
              loading={submitting}
              disabled={uploadingImages}
            >
              <AlertTriangle className="h-4 w-4" />
              Broadcast Emergency SOS
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
