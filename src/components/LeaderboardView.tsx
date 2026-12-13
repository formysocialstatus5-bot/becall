import { Trophy, Users } from 'lucide-react';
import type { OperatorProfile, Order } from '../types/becall';
import { buildOperatorLeaderboard, formatUzs } from '../utils/calculations';

interface LeaderboardViewProps {
  operators: OperatorProfile[];
  orders: Order[];
  activeOperatorId?: string;
}

export function LeaderboardView({
  operators,
  orders,
  activeOperatorId,
}: LeaderboardViewProps) {
  const board = buildOperatorLeaderboard(operators, orders);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#F9FAFB]">
            20 ta ishchi reytingi va umumiy kassa
          </h1>
          <p className="text-sm text-[#8E9694] mt-0.5">
            Uspeshno (qabul qilib olingan) zakaslar bo‘yicha jonli reyting va Top-3 o‘rinlar
          </p>
        </div>

        <div className="bento-card rounded-2xl px-5 py-3 flex items-center gap-6">
          <div>
            <div className="text-xs text-[#8E9694]">Jamoa umumiy kassasi</div>
            <div className="text-lg font-extrabold font-mono-num text-[#22C55E]">
              {formatUzs(board.teamTotalAcceptedKassa)} so‘m
            </div>
          </div>
          <div className="h-8 w-px bg-[#232927]" />
          <div>
            <div className="text-xs text-[#8E9694]">Jami 12% ulush</div>
            <div className="text-lg font-extrabold font-mono-num text-[#F9FAFB]">
              {formatUzs(board.teamTotalPayout12)} so‘m
            </div>
          </div>
        </div>
      </div>

      {/* Top 3 Podium */}
      <section aria-label="Top 3 o‘rinlar" className="grid md:grid-cols-3 gap-4">
        {board.topThree.map((entry) => {
          const isFirst = entry.rank === 1;
          return (
            <div
              key={entry.operator.id}
              className={`bento-card-glow rounded-2xl p-5 space-y-3 ${
                isFirst ? 'border-[#F59E0B]/60' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-2.5 py-1 rounded-full border ${
                    entry.rank === 1
                      ? 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/35'
                      : entry.rank === 2
                        ? 'bg-[#22C55E]/15 text-[#4ADE80] border-[#22C55E]/35'
                        : 'bg-[#1C2120] text-[#F9FAFB] border-[#232927]'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>{entry.rank}-o‘rin</span>
                </span>
                <span className="text-xs text-[#8E9694] font-mono-num">
                  {entry.acceptedCount} ta qabul
                </span>
              </div>

              <div>
                <div className="text-base font-bold text-[#F9FAFB]">
                  {entry.operator.name}
                </div>
                <div className="text-xl font-extrabold font-mono-num text-[#22C55E] mt-1">
                  {formatUzs(entry.acceptedKassa)} so‘m
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-[#232927]">
                <div className="flex justify-between text-xs text-[#8E9694]">
                  <span>12% daromad:</span>
                  <span className="font-mono-num font-semibold text-[#F9FAFB]">
                    {formatUzs(entry.operatorPayout12)} so‘m
                  </span>
                </div>
                <div className="flex justify-between text-xs text-[#8E9694]">
                  <span>Reja bajarilishi:</span>
                  <span className="font-mono-num font-semibold text-[#F59E0B]">
                    {entry.targetProgressPct}%
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Full 20-Worker Table */}
      <section aria-label="Barcha operatorlar jadvali" className="bento-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#22C55E]" />
            <h2 className="text-base font-bold text-[#F9FAFB]">
              Barcha ishchilar reytingi ({board.entries.length} nafar)
            </h2>
          </div>
          <span className="text-xs text-[#8E9694] font-mono-num">
            Jami zakaslar: {board.teamTotalOrders}
          </span>
        </div>

        {/* Mobile Cards */}
        <div className="sm:hidden divide-y divide-[#232927]">
          {board.entries.map((entry) => {
            const isSelf = entry.operator.id === activeOperatorId;
            return (
              <div
                key={entry.operator.id}
                className={`py-3 space-y-1.5 ${isSelf ? 'bg-[#22C55E]/10 px-2.5 rounded-xl' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-[#F9FAFB]">
                    <span className="font-mono-num text-[#8E9694] mr-1.5">#{entry.rank}</span>
                    {entry.operator.name}
                    {isSelf && <span className="ml-1.5 text-xs text-[#22C55E]">(Siz)</span>}
                  </span>
                  <span className="font-mono-num text-xs font-bold text-[#F59E0B]">
                    {entry.targetProgressPct}%
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono-num font-bold text-[#F9FAFB]">
                    {formatUzs(entry.acceptedKassa)} so‘m
                  </span>
                  <span className="font-mono-num text-[#22C55E]">
                    12%: {formatUzs(entry.operatorPayout12)} so‘m
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#232927] text-xs font-semibold text-[#8E9694]">
                <th className="py-2.5 pr-4">O‘rin</th>
                <th className="py-2.5 pr-4">Operator</th>
                <th className="py-2.5 pr-4 text-right">Zakas</th>
                <th className="py-2.5 pr-4 text-right">Uspeshno</th>
                <th className="py-2.5 pr-4 text-right">Umumiy Kassa</th>
                <th className="py-2.5 pr-4 text-right">12% Ulush</th>
                <th className="py-2.5 pr-4 text-right">Haftalik reja</th>
                <th className="py-2.5 text-right">Bajarildi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232927] text-sm">
              {board.entries.map((entry) => {
                const isSelf = entry.operator.id === activeOperatorId;
                return (
                  <tr
                    key={entry.operator.id}
                    className={
                      isSelf
                        ? 'bg-[#22C55E]/10 font-medium'
                        : 'hover:bg-[#1C2120]/60 transition-colors'
                    }
                  >
                    <td className="py-3 pr-4 font-mono-num font-bold text-[#F9FAFB]">
                      #{entry.rank}
                    </td>
                    <td className="py-3 pr-4 text-[#F9FAFB]">
                      <span className="font-semibold">{entry.operator.name}</span>
                      {isSelf && (
                        <span className="ml-2 text-xs font-semibold text-[#22C55E]">
                          (Siz)
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono-num text-[#8E9694]">
                      {entry.ordersCount}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono-num text-[#22C55E] font-semibold">
                      {entry.acceptedCount}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono-num font-bold text-[#F9FAFB] whitespace-nowrap">
                      {formatUzs(entry.acceptedKassa)} so‘m
                    </td>
                    <td className="py-3 pr-4 text-right font-mono-num text-[#22C55E] whitespace-nowrap">
                      {formatUzs(entry.operatorPayout12)} so‘m
                    </td>
                    <td className="py-3 pr-4 text-right font-mono-num text-[#8E9694] whitespace-nowrap">
                      {formatUzs(entry.weeklyTarget)} so‘m
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-2 justify-end">
                        <div className="w-16 h-1.5 bg-[#0B0E0D] border border-[#232927] rounded-full overflow-hidden hidden sm:block">
                          <div
                            className="h-full bg-[#22C55E]"
                            style={{ width: `${entry.targetProgressPct}%` }}
                          />
                        </div>
                        <span className="font-mono-num text-xs font-semibold text-[#F9FAFB] w-9 text-right">
                          {entry.targetProgressPct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
