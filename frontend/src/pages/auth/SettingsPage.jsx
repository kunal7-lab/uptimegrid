import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Building2, KeyRound, Palette, User } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { ROLE_LABELS } from '../../constants';
import { authApi, orgApi } from '../../services/api';
import { logoutUser, setUser } from '../../store/authSlice';
import { changePasswordSchema, profileSchema } from '../../validators/auth.validator';

export function SettingsPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    jobTitle: user?.jobTitle || '',
  });
  const [profileErrors, setProfileErrors] = useState({});
  const [savingProfile, setSavingProfile] = useState(false);

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwErrors, setPwErrors] = useState({});
  const [savingPw, setSavingPw] = useState(false);

  const [org, setOrg] = useState(null);
  const [orgForm, setOrgForm] = useState({ name: '', contactPhone: '', industrialZone: '' });
  const [savingOrg, setSavingOrg] = useState(false);

  useEffect(() => {
    if (!user?.organizationId) return undefined;
    const controller = new AbortController();
    orgApi
      .getMyOrganization(controller.signal)
      .then(({ data }) => {
        if (data?.organization) {
          setOrg(data.organization);
          setOrgForm({
            name: data.organization.name || '',
            contactPhone: data.organization.contactPhone || '',
            industrialZone: data.organization.address?.industrialZone || '',
          });
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [user?.organizationId]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const parsed = profileSchema.safeParse(profileForm);
    if (!parsed.success) {
      const errs = {};
      for (const i of parsed.error.issues) errs[i.path[0]] = i.message;
      setProfileErrors(errs);
      return;
    }
    setProfileErrors({});
    setSavingProfile(true);
    try {
      const { data } = await authApi.updateProfile(parsed.data);
      dispatch(setUser({ ...user, ...data.user }));
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err.message || 'Failed to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    const parsed = changePasswordSchema.safeParse(pwForm);
    if (!parsed.success) {
      const errs = {};
      for (const i of parsed.error.issues) errs[i.path[0]] = i.message;
      setPwErrors(errs);
      return;
    }
    setPwErrors({});
    setSavingPw(true);
    try {
      await authApi.changePassword({
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
      });
      toast.success('Password changed. Please sign in again.');
      await dispatch(logoutUser());
      navigate('/login');
    } catch (err) {
      toast.error(err.message || 'Password change failed');
    } finally {
      setSavingPw(false);
    }
  };

  const handleSaveOrg = async (e) => {
    e.preventDefault();
    setSavingOrg(true);
    try {
      const { data } = await orgApi.updateMyOrganization({
        name: orgForm.name,
        contactPhone: orgForm.contactPhone,
        address: { industrialZone: orgForm.industrialZone },
      });
      setOrg(data.organization);
      toast.success('Organization details updated');
    } catch (err) {
      toast.error(err.message || 'Organization update failed');
    } finally {
      setSavingOrg(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Badge tone="amber">ACCOUNT &amp; ORGANIZATION</Badge>
        <h1 className="mt-2 font-display text-2xl font-bold">Operator Settings</h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Operator Profile"
            subtitle={`Role: ${ROLE_LABELS[user?.role] || user?.role}`}
            action={<User className="h-4 w-4 text-[var(--ug-accent)]" />}
          />
          <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
            <Input
              label="Full Name"
              value={profileForm.name}
              onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
              error={profileErrors.name}
            />
            <Input
              label="Job Title"
              value={profileForm.jobTitle}
              onChange={(e) => setProfileForm({ ...profileForm, jobTitle: e.target.value })}
            />
            <Input
              label="Phone"
              value={profileForm.phone}
              onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
            />
            <Button type="submit" loading={savingProfile}>
              Save Profile
            </Button>
          </form>
        </Card>

        <Card>
          <CardHeader
            title="Security & Password"
            subtitle="Changing password revokes all active refresh sessions."
            action={<KeyRound className="h-4 w-4 text-[var(--ug-accent)]" />}
          />
          <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
            <Input
              label="Current Password"
              type="password"
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
              error={pwErrors.currentPassword}
            />
            <Input
              label="New Password"
              type="password"
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
              error={pwErrors.newPassword}
            />
            <Input
              label="Confirm New Password"
              type="password"
              value={pwForm.confirmPassword}
              onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
              error={pwErrors.confirmPassword}
            />
            <Button type="submit" variant="outline" loading={savingPw}>
              Update Password
            </Button>
          </form>
        </Card>

        <Card>
          <CardHeader
            title="Organization Record"
            subtitle={org ? `Status: ${org.verificationStatus}` : 'No linked organization'}
            action={<Building2 className="h-4 w-4 text-[var(--ug-accent)]" />}
          />
          {org ? (
            <form onSubmit={handleSaveOrg} className="mt-4 space-y-4">
              <Input
                label="Organization Name"
                value={orgForm.name}
                onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })}
              />
              <Input
                label="Contact Phone"
                value={orgForm.contactPhone}
                onChange={(e) => setOrgForm({ ...orgForm, contactPhone: e.target.value })}
              />
              <Input
                label="Industrial Zone"
                value={orgForm.industrialZone}
                onChange={(e) => setOrgForm({ ...orgForm, industrialZone: e.target.value })}
              />
              <Button type="submit" loading={savingOrg}>
                Save Organization
              </Button>
            </form>
          ) : (
            <div className="mt-4">
              <Button onClick={() => navigate('/app/onboarding')}>
                Complete Organization Onboarding
              </Button>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Display & Theme Preference"
            subtitle="Choose Dark, Light, or follow OS system preference."
            action={<Palette className="h-4 w-4 text-[var(--ug-accent)]" />}
          />
          <div className="mt-5 space-y-3">
            <ThemeToggle showModeOptions />
            <p className="text-xs text-[var(--ug-text-muted)]">
              Dark mode (`#080A0C`) is optimized for high-contrast control room visibility.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
