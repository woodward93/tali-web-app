/**
 * Central icon set for the app.
 *
 * Every icon in the UI comes from Tabler (outline, rounded joins) rendered with a
 * single stroke weight, so the whole product shares one visual language. Pages
 * import icons from here – never from an icon package directly – which keeps the
 * set consistent and makes future swaps a one-file change.
 */
import { forwardRef } from 'react';
import type { ComponentType, SVGProps } from 'react';
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconArrowDownRight,
  IconArrowLeft,
  IconArrowRight,
  IconArrowUpRight,
  IconBalloon,
  IconBolt,
  IconBuilding,
  IconBuildingBank,
  IconBuildingStore,
  IconBulb,
  IconCalendar,
  IconChartBar,
  IconChartLine,
  IconCheck,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconChevronUp,
  IconCircleCheck,
  IconCircleX,
  IconCoins,
  IconCommand,
  IconConfetti,
  IconCreditCard,
  IconCurrencyDollar,
  IconDiscount,
  IconDots,
  IconEdit,
  IconExternalLink,
  IconEye,
  IconEyeOff,
  IconFileDownload,
  IconFileInvoice,
  IconFilter,
  IconGift,
  IconHeart,
  IconHelpCircle,
  IconInbox,
  IconLayoutDashboard,
  IconLayoutSidebarLeftCollapse,
  IconLoader2,
  IconLock,
  IconLogout,
  IconMail,
  IconMenu2,
  IconMessageCircle,
  IconMinus,
  IconPackage,
  IconPencil,
  IconPlus,
  IconReceipt,
  IconSearch,
  IconSelector,
  IconSend,
  IconSettings,
  IconShare,
  IconShieldCheck,
  IconShoppingBag,
  IconShoppingCart,
  IconSparkles,
  IconStar,
  IconTag,
  IconTrash,
  IconTrendingDown,
  IconTrendingUp,
  IconTruck,
  IconUpload,
  IconUser,
  IconUsers,
  IconVolume,
  IconVolumeOff,
  IconWallet,
  IconX,
} from '@tabler/icons-react';

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'ref' | 'stroke'> & {
  size?: number | string;
  stroke?: number | string;
  title?: string;
};
export type IconComponent = ComponentType<IconProps>;

/** Default stroke weight used everywhere – thin, like the design references. */
export const ICON_STROKE = 1.75;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function themed(Icon: any, name: string): IconComponent {
  const Themed = forwardRef<SVGSVGElement, IconProps>((props, ref) => (
    <Icon ref={ref} stroke={ICON_STROKE} aria-hidden="true" {...props} />
  ));
  Themed.displayName = name;
  return Themed as unknown as IconComponent;
}

export const AlertCircle = themed(IconAlertCircle, 'AlertCircle');
export const AlertTriangle = themed(IconAlertTriangle, 'AlertTriangle');
export const ArrowDownRight = themed(IconArrowDownRight, 'ArrowDownRight');
export const ArrowLeft = themed(IconArrowLeft, 'ArrowLeft');
export const ArrowRight = themed(IconArrowRight, 'ArrowRight');
export const ArrowUpRight = themed(IconArrowUpRight, 'ArrowUpRight');
export const Balloon = themed(IconBalloon, 'Balloon');
export const BarChart2 = themed(IconChartBar, 'BarChart2');
export const Brain = themed(IconSparkles, 'Brain');
export const Building2 = themed(IconBuilding, 'Building2');
export const Calendar = themed(IconCalendar, 'Calendar');
export const ChartLine = themed(IconChartLine, 'ChartLine');
export const Check = themed(IconCheck, 'Check');
export const CheckCircle = themed(IconCircleCheck, 'CheckCircle');
export const ChevronDown = themed(IconChevronDown, 'ChevronDown');
export const ChevronLeft = themed(IconChevronLeft, 'ChevronLeft');
export const ChevronRight = themed(IconChevronRight, 'ChevronRight');
export const ChevronUp = themed(IconChevronUp, 'ChevronUp');
export const ChevronsUpDown = themed(IconSelector, 'ChevronsUpDown');
export const Coins = themed(IconCoins, 'Coins');
export const Command = themed(IconCommand, 'Command');
export const Confetti = themed(IconConfetti, 'Confetti');
export const CreditCard = themed(IconCreditCard, 'CreditCard');
export const Discount = themed(IconDiscount, 'Discount');
export const DollarSign = themed(IconCurrencyDollar, 'DollarSign');
export const MoreHorizontal = themed(IconDots, 'MoreHorizontal');
export const Edit2 = themed(IconEdit, 'Edit2');
export const ExternalLink = themed(IconExternalLink, 'ExternalLink');
export const Eye = themed(IconEye, 'Eye');
export const EyeOff = themed(IconEyeOff, 'EyeOff');
export const FileDown = themed(IconFileDownload, 'FileDown');
export const FileText = themed(IconFileInvoice, 'FileText');
export const Filter = themed(IconFilter, 'Filter');
export const Gift = themed(IconGift, 'Gift');
export const Heart = themed(IconHeart, 'Heart');
export const HelpCircle = themed(IconHelpCircle, 'HelpCircle');
export const Inbox = themed(IconInbox, 'Inbox');
export const Landmark = themed(IconBuildingBank, 'Landmark');
export const LayoutDashboard = themed(IconLayoutDashboard, 'LayoutDashboard');
export const Lightbulb = themed(IconBulb, 'Lightbulb');
export const Loader2 = themed(IconLoader2, 'Loader2');
export const Lock = themed(IconLock, 'Lock');
export const LogOut = themed(IconLogout, 'LogOut');
export const Mail = themed(IconMail, 'Mail');
export const Menu = themed(IconMenu2, 'Menu');
export const MessageCircle = themed(IconMessageCircle, 'MessageCircle');
export const Minus = themed(IconMinus, 'Minus');
export const Package = themed(IconPackage, 'Package');
export const Pencil = themed(IconPencil, 'Pencil');
export const Plus = themed(IconPlus, 'Plus');
export const Receipt = themed(IconReceipt, 'Receipt');
export const Search = themed(IconSearch, 'Search');
export const Send = themed(IconSend, 'Send');
export const Settings = themed(IconSettings, 'Settings');
export const Share2 = themed(IconShare, 'Share2');
export const ShieldCheck = themed(IconShieldCheck, 'ShieldCheck');
export const ShoppingBag = themed(IconShoppingBag, 'ShoppingBag');
export const ShoppingCart = themed(IconShoppingCart, 'ShoppingCart');
export const SidebarCollapse = themed(IconLayoutSidebarLeftCollapse, 'SidebarCollapse');
export const Sparkles = themed(IconSparkles, 'Sparkles');
export const Star = themed(IconStar, 'Star');
export const Store = themed(IconBuildingStore, 'Store');
export const Tag = themed(IconTag, 'Tag');
export const Trash2 = themed(IconTrash, 'Trash2');
export const TrendingDown = themed(IconTrendingDown, 'TrendingDown');
export const TrendingUp = themed(IconTrendingUp, 'TrendingUp');
export const Truck = themed(IconTruck, 'Truck');
export const Upload = themed(IconUpload, 'Upload');
export const User = themed(IconUser, 'User');
export const Users = themed(IconUsers, 'Users');
export const Volume2 = themed(IconVolume, 'Volume2');
export const VolumeX = themed(IconVolumeOff, 'VolumeX');
export const Wallet = themed(IconWallet, 'Wallet');
export const X = themed(IconX, 'X');
export const XCircle = themed(IconCircleX, 'XCircle');
export const Zap = themed(IconBolt, 'Zap');

/**
 * The tali brand mark (calculator glyph). Kept as its own SVG so the logo stays
 * exactly as it is today while the rest of the icon set changes.
 */
export const Calculator = forwardRef<SVGSVGElement, IconProps>(
  ({ stroke = 2, size = 24, ...props }, ref) => (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <rect width="16" height="20" x="4" y="2" rx="2" />
      <line x1="8" x2="16" y1="6" y2="6" />
      <line x1="16" x2="16" y1="14" y2="18" />
      <path d="M16 10h.01" />
      <path d="M12 10h.01" />
      <path d="M8 10h.01" />
      <path d="M12 14h.01" />
      <path d="M8 14h.01" />
      <path d="M12 18h.01" />
      <path d="M8 18h.01" />
    </svg>
  )
);
Calculator.displayName = 'Calculator';
