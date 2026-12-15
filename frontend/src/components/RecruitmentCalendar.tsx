import { useState } from 'react';
import {
  Button, Calendar, Chip, Divider, Drawer, DrawerBody, DrawerContent,
  DrawerHeader, HeroUIProvider, Input, Link, Popover, PopoverContent, PopoverTrigger,
  Spinner, Tooltip
} from '@heroui/react';
import { parseDate } from '@internationalized/date';
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { listRadarCalendar, type CalendarEntry } from '../api/radar';
import { AlertBanner } from './AlertBanner';

export function RecruitmentCalendar() {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<CalendarEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  async function showCalendar() {
    setOpen(true);
    setEntries(null);
    setFailed(false);
    try {
      setEntries(await listRadarCalendar());
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <Tooltip content="招聘日历">
        <Button isIconOnly variant="flat" aria-label="招聘日历" onPress={showCalendar}>
          <CalendarDays size={17} />
        </Button>
      </Tooltip>
      <Drawer isOpen={open} onOpenChange={setOpen} placement="right" size="lg">
        <DrawerContent>
          <DrawerHeader className="items-baseline gap-3">
            招聘日历
            <span className="text-small font-normal text-default-500">以企业原文为准</span>
          </DrawerHeader>
          <DrawerBody className="gap-0 pb-6 pt-0">
            {failed ? (
              <AlertBanner tone="error" message="未能载入招聘日历" actionLabel="重试" onAction={showCalendar} />
            ) : entries === null ? (
              <Spinner className="deferred-loading my-20" aria-label="加载招聘日历" />
            ) : (
              <Agenda entries={entries} />
            )}
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </>
  );
}

function Agenda({ entries }: { entries: CalendarEntry[] }) {
  const [query, setQuery] = useState('');
  const [day, setDay] = useState<string | null>(null);
  const term = query.trim().toLowerCase();
  const groups = new Map<string, CalendarEntry[]>();
  for (const entry of entries) {
    if (term && ![entry.company, ...entry.cities].some((value) => value.toLowerCase().includes(term))) continue;
    const group = groups.get(entry.end);
    if (group) group.push(entry);
    else groups.set(entry.end, [entry]);
  }
  const dates = [...groups.keys()];

  return (
    <>
      <div className="flex flex-col gap-3 border-b border-default-200 pb-3">
        <Input
          aria-label="搜索企业或城市"
          placeholder="搜索企业或城市"
          isClearable
          startContent={<Search size={16} className="shrink-0 text-default-500" />}
          value={query}
          onValueChange={(value) => { setQuery(value); setDay(null); }}
        />
        {dates.length > 0 && <DateNavigation dates={dates} day={day} onChange={setDay} />}
      </div>
      <div key={day ?? query} className="min-h-0 flex-1 overflow-y-auto">
        {dates.length === 0 && (
          <p role="status" className="py-16 text-center text-default-500">
            {term ? '没有匹配的招聘批次' : '暂无即将截止的招聘批次'}
          </p>
        )}
        {[...groups].map(([date, batch]) => (!day || date === day) && (
          <section key={date}>
            <h3 className="sticky top-0 z-10 bg-content1 py-3 font-semibold">
              <time dateTime={date}>{dateLabel(date)}</time> 截止
            </h3>
            {batch.map((entry, index) => (
              <article key={index} className="pb-4">
                <div className="flex items-start justify-between gap-3">
                  <h4 className="font-medium">{entry.company}</h4>
                  <Link isExternal href={entry.url} aria-label={`查看${entry.company}招聘原文`} size="sm" className="shrink-0 gap-1">
                    招聘原文 <ArrowUpRight size={14} />
                  </Link>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-small text-default-500">
                  <Chip size="sm" color="primary" variant="flat">{entry.type}</Chip>
                  {entry.year && <span>{entry.year} 届</span>}
                  {entry.cities.length > 0 && <span>{entry.cities.join('、')}</span>}
                </div>
              </article>
            ))}
            <Divider />
          </section>
        ))}
      </div>
    </>
  );
}

function DateNavigation({ dates, day, onChange }: {
  dates: string[];
  day: string | null;
  onChange: (day: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const index = day ? dates.indexOf(day) : -1;
  const previous = dates[index - 1];
  const next = dates[index + 1];
  const first = parseDate(dates[0]!);

  return (
    <div className="flex items-center justify-between gap-1">
      <Button isIconOnly size="sm" variant="light" aria-label="上个截止日"
        isDisabled={!previous} onPress={() => previous && onChange(previous)}>
        <ChevronLeft size={17} />
      </Button>
      <Popover placement="bottom" isOpen={open} onOpenChange={setOpen}>
        <PopoverTrigger>
          <Button size="sm" variant="flat" startContent={<CalendarDays size={15} />} aria-label="选择截止日期">
            {day ? dateLabel(day) : '全部截止日期'}
          </Button>
        </PopoverTrigger>
        <PopoverContent aria-label="选择截止日期" className="p-0">
          <HeroUIProvider locale="zh-CN" reducedMotion="user">
            <Calendar
              aria-label="招聘截止日期"
              minValue={first}
              maxValue={parseDate(dates[dates.length - 1]!)}
              defaultFocusedValue={day ? parseDate(day) : first}
              isDateUnavailable={(value) => !dates.includes(value.toString())}
              onChange={(value) => { onChange(String(value)); setOpen(false); }}
              bottomContent={
                <Button size="sm" variant="light" color="primary"
                  onPress={() => { onChange(null); setOpen(false); }}>
                  全部日期
                </Button>
              }
            />
          </HeroUIProvider>
        </PopoverContent>
      </Popover>
      <Button isIconOnly size="sm" variant="light" aria-label="下个截止日"
        isDisabled={!next} onPress={() => next && onChange(next)}>
        <ChevronRight size={17} />
      </Button>
    </div>
  );
}

function dateLabel(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('zh-CN', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'short'
  });
}
