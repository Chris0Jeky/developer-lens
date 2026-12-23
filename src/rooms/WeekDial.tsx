import { ArrowRight } from 'lucide-react'
import { counted, dialPart, dialPoint, monthMarks, WEEKDAYS } from '../lib/systemWeeks'
import { EventCounts, WeekDays, WeekPicker, WeekSteps, WeekTable, type PictureProps } from './WeekParts'

const HUB = 46
const RIM = 92

export function WeekDial({ consoleHref, model, navigate, onHover, onKeep, week }: PictureProps) {
  const { weeks } = model
  const now = weeks[week]
  const most = Math.max(1, ...weeks.flatMap(({ days }) => days.map((day) => day?.signals ?? 0)))
  const slot = 1 / (weeks.length * 7)
  const wedge = [dialPoint(week / weeks.length, RIM), dialPoint((week + 1) / weeks.length, RIM), dialPoint((week + 1) / weeks.length, HUB), dialPoint(week / weeks.length, HUB)]

  return (
    <>
      <div className="dial-view">
        <div className="dial">
          <svg aria-hidden="true" viewBox="-100 -100 200 200">
            <circle className="dial__ring" r={(HUB + RIM) / 2} />
            <circle className="dial__ring" r={RIM} />
            <path className="dial__week" d={`M${wedge[0]}A${RIM},${RIM} 0 0 1 ${wedge[1]}L${wedge[2]}A${HUB},${HUB} 0 0 0 ${wedge[3]}Z`} />
            <g strokeWidth={Math.min(3, ((2 * Math.PI * HUB) / (weeks.length * 7)) * 0.66)}>
              {weeks.flatMap(({ days, week: monday }, index) =>
                days.map((day, weekday) => {
                  if (!day) return null
                  const part = (index * 7 + weekday + 0.5) * slot
                  const reach = day.signals > 0 ? HUB + 3 + (RIM - HUB - 3) * (day.signals / most) : HUB + 1
                  return (
                    <path
                      className="dial__day"
                      d={`M${dialPoint(part, HUB)}L${dialPoint(part, reach)}`}
                      data-none={day.signals === 0 || undefined}
                      data-now={index === week || undefined}
                      data-weekend={weekday > 4 || undefined}
                      key={`${monday}-${weekday}`}
                    />
                  )
                }),
              )}
            </g>
            <circle className="dial__hub" r={HUB - 3} />
          </svg>
          {monthMarks(weeks).map(({ week: start, label }) => {
            const [x, y] = dialPoint(start / weeks.length, 97).split(',').map(Number)
            return (
              <span aria-hidden="true" className="dial__month" key={start} style={{ left: `${50 + x / 2}%`, top: `${50 + y / 2}%` }}>
                {label}
              </span>
            )
          })}
          <p className="dial__reading" data-testid="dial-reading">
            <strong>{now.total.toLocaleString('en-GB')}</strong>
            {now.total === 1 ? 'signal' : 'signals'}
            <span>Week of {now.label}</span>
          </p>
          <WeekPicker
            describe={`Week of ${now.label}: ${counted(now.total, 'signal')}, ${counted(now.activeDays, 'active day')}`}
            model={model}
            onHover={onHover}
            onKeep={onKeep}
            partAt={(x, y) => dialPart(x - 0.5, y - 0.5)}
            week={week}
          />
        </div>
        <div className="dial-view__week">
          <header>
            <strong className="rhythm__week">Week of {now.label}</strong>
            <WeekSteps count={weeks.length} onKeep={onKeep} week={week} />
          </header>
          <EventCounts week={now} />
          <WeekDays week={now} />
          <a className="rhythm__open" href={consoleHref} onClick={navigate}>
            Open in the console <ArrowRight aria-hidden="true" size={15} />
          </a>
        </div>
      </div>
      <p className="rhythm__note">
        Each line is one day, and its length is what was seen that day. Saturdays and Sundays are blue. The opening at the
        top is where the window begins and ends. In the table, an empty place is a day outside the window.
      </p>
      <WeekTable
        columns={WEEKDAYS.map((label, weekday) => ({ label, value: (index) => weeks[index].days[weekday]?.signals }))}
        model={model}
        summary="The same days as a table"
        week={week}
      />
    </>
  )
}
