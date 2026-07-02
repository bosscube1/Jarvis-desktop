import type { ComponentType } from 'react'
import type { WidgetType } from '@shared/widgets'
import type { WidgetProps } from './types'
import ClockWidget from './ClockWidget'
import WeatherWidget from './WeatherWidget'
import SystemWidget from './SystemWidget'
import NotesWidget from './NotesWidget'
import TodoWidget from './TodoWidget'
import PomodoroWidget from './PomodoroWidget'
import BatteryWidget from './BatteryWidget'
import MediaWidget from './MediaWidget'
import CryptoWidget from './CryptoWidget'
import ChartWidget from './ChartWidget'
import FearGreedWidget from './FearGreedWidget'
import FundingWidget from './FundingWidget'
import LiquidationsWidget from './LiquidationsWidget'
import NewsWidget from './NewsWidget'

/**
 * Widget type → React component. Size metadata lives in @shared/widgets
 * (WIDGET_META) because the main process needs it for default layouts.
 * Plugin widgets (M9) register into this map at runtime.
 */

export const WIDGET_COMPONENTS: Record<WidgetType, ComponentType<WidgetProps>> = {
  clock: ClockWidget,
  weather: WeatherWidget,
  system: SystemWidget,
  notes: NotesWidget,
  todo: TodoWidget,
  pomodoro: PomodoroWidget,
  battery: BatteryWidget,
  media: MediaWidget,
  crypto: CryptoWidget,
  chart: ChartWidget,
  feargreed: FearGreedWidget,
  funding: FundingWidget,
  liquidations: LiquidationsWidget,
  news: NewsWidget
}
