import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';

export default function SignupPage() {
  const { signup } = useAuth();
  const [form, setForm] = useState({
    fullName: '', username: '', email: '',
    password: '', confirmPassword: '',
    language: 'en', businessName: '',
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
    setErrors({ ...errors, [e.target.name]: '' });
    setApiError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const newErrors = {};
    if (!form.fullName) newErrors.fullName = 'Full name is required';
    if (!form.username) newErrors.username = 'Username is required';
    if (!form.email) newErrors.email = 'Email is required';
    if (!form.password) newErrors.password = 'Password is required';
    if (form.password.length < 8) newErrors.password = 'Password must be at least 8 characters';
    if (form.password !== form.confirmPassword) newErrors.confirmPassword = 'Passwords do not match';
    if (Object.keys(newErrors).length) { setErrors(newErrors); return; }

    setLoading(true);
    try {
      await signup(form);
    } catch (err) {
      const data = err.response?.data;
      if (data?.details) {
        const fieldErrors = {};
        data.details.forEach(d => { fieldErrors[d.field] = d.message; });
        setErrors(fieldErrors);
      } else {
        setApiError(data?.error || 'Signup failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 lg:hidden mb-2">PayFollowup</h1>
        <h2 className="text-2xl font-bold text-gray-900">Create your account</h2>
        <p className="mt-1 text-sm text-gray-500">Start managing your invoices and payments</p>
      </div>

      {apiError && (
        <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">{apiError}</div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input label="Full Name" name="fullName" value={form.fullName} onChange={handleChange} error={errors.fullName} placeholder="John Doe" />
        <Input label="Username" name="username" value={form.username} onChange={handleChange} error={errors.username} placeholder="johndoe" />
        <Input label="Email" name="email" type="email" value={form.email} onChange={handleChange} error={errors.email} placeholder="john@example.com" />
        <Input label="Password" name="password" type="password" value={form.password} onChange={handleChange} error={errors.password} placeholder="Min. 8 characters" />
        <Input label="Confirm Password" name="confirmPassword" type="password" value={form.confirmPassword} onChange={handleChange} error={errors.confirmPassword} placeholder="Confirm your password" />
        <Select
          label="Preferred Language"
          name="language"
          value={form.language}
          onChange={handleChange}
          options={[
            { value: 'en', label: 'English' },
            { value: 'ta', label: 'Tamil (Coming Soon)' },
            { value: 'hi', label: 'Hindi (Coming Soon)' },
          ]}
        />
        <Input label="Business Name (Optional)" name="businessName" value={form.businessName} onChange={handleChange} placeholder="Your business name" />
        <Button type="submit" className="w-full" loading={loading}>
          Create Account
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-gray-500">
        Already have an account?{' '}
        <Link to="/login" className="text-primary-600 hover:text-primary-700 font-medium">
          Sign in
        </Link>
      </p>
    </div>
  );
}
