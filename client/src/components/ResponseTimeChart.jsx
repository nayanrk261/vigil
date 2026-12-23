import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export default function ResponseTimeChart({ data, interactive = true }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} unit=" ms" width={70} />
        {interactive && <Tooltip contentStyle={{ background: 'var(--raised)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)', boxShadow: '0 8px 24px rgb(0 0 0 / .16)' }} labelStyle={{ color: 'var(--muted)' }} />}
        <Line
          type="monotone"
          dataKey="avgResponseMs"
          name="Avg response (ms)"
          stroke="var(--chart-line)"
          strokeWidth={2}
          dot={{ r: 2 }}
          activeDot={interactive ? { r: 4 } : false}
          connectNulls
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
