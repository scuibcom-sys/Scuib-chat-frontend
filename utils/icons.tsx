import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Eye,
  Lock,
  Mail,
  Mouse,
} from "lucide-react";

export const LogoIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className}
    width="100"
    height="103"
    viewBox="0 0 100 103"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path
      d="M38.1801 53.5947C38.0963 56.1308 35.5881 57.7742 33.3705 56.7459L28.7988 54.6259C26.2901 53.4625 26.0432 49.839 28.3688 48.3152L33.1132 45.2067C35.4389 43.683 38.4474 45.4971 38.3526 48.3662L38.1801 53.5947Z"
      fill="currentColor"
    />
    <path
      d="M35.8053 62.2887C29.5216 69.3457 18.9593 69.7373 12.2138 63.1635C5.46824 56.5897 5.09387 45.5399 11.3776 38.483C17.6613 31.426 28.2235 31.0344 34.9691 37.6082C41.7146 44.182 4.52183 46.1824 35.8053 62.2887Z"
      fill="currentColor"
    />
    <path
      d="M46.9604 39.7694C44.5438 39.5511 43.1044 36.8458 44.2003 34.582L46.4598 29.9149C47.6997 27.3538 51.1714 27.2828 52.5061 29.7911L55.2289 34.9082C56.5635 37.4166 54.6766 40.4661 51.9426 40.2192L46.9604 39.7694Z"
      fill="currentColor"
    />
    <path
      d="M38.7835 36.8397C32.3709 29.9108 32.5417 18.8555 39.1649 12.1469C45.7881 5.43834 56.3555 5.61697 62.7681 12.5459C69.1807 19.4748 69.0099 30.5301 62.3867 37.2387C55.7635 43.9473 55.7718 4.9862 38.7835 36.8397Z"
      fill="currentColor"
    />
    <path
      d="M52.8226 63.3598C55.2329 63.6445 56.6039 66.3884 55.4514 68.6213L53.0754 73.2246C51.7716 75.7507 48.2993 75.7263 47.028 73.1821L44.4348 67.9919C43.1637 65.4477 45.1266 62.4511 47.8534 62.7731L52.8226 63.3598Z"
      fill="currentColor"
    />
    <path
      d="M60.923 66.5133C67.1592 73.6162 66.7107 84.663 59.9212 91.1871C53.1317 97.7112 42.5724 97.242 36.3362 90.139C30.1 83.0361 30.5485 71.9894 37.338 65.4653C44.1275 58.9412 43.1401 97.8886 60.923 66.5133Z"
      fill="currentColor"
    />
    <path
      d="M61.8148 50.7021C61.8934 48.1658 64.3983 46.5168 66.618 47.5402L71.194 49.65C73.7051 50.8077 73.9594 54.4306 71.6369 55.9597L66.8988 59.0787C64.5762 60.6077 61.5641 58.8002 61.653 55.9309L61.8148 50.7021Z"
      fill="currentColor"
    />
    <path
      d="M64.1721 42.0028C70.4414 34.9318 81.0028 34.5166 87.7617 41.0753C94.5207 47.634 94.9176 58.6829 88.6483 65.7539C82.379 72.8249 71.8176 73.2401 65.0586 66.6814C58.2997 60.1227 95.4883 58.0392 64.1721 42.0028Z"
      fill="currentColor"
    />
  </svg>
);

export const MouseIcon: React.FC<{ className?: string }> = ({ className }) => (
  <Mouse className={className ?? "h-5 w-5"} strokeWidth={1.9} />
);

export const TriangleInfoIcon: React.FC<{ className?: string }> = ({ className }) => (
  <AlertTriangle className={className ?? "h-5 w-5"} strokeWidth={1.9} />
);

export const LockIcon: React.FC<{ className?: string }> = ({ className }) => (
  <Lock className={className ?? "h-5 w-5"} strokeWidth={1.9} />
);

export const EyeIcon: React.FC<{ className?: string }> = ({ className }) => (
  <Eye className={className ?? "h-5 w-5"} strokeWidth={1.9} />
);

export const ArrowRightIcon: React.FC<{ className?: string }> = ({ className }) => (
  <ArrowRight className={className ?? "h-5 w-5"} strokeWidth={2} />
);

export const ArrowRight1Icon: React.FC<{ className?: string }> = ({ className }) => (
  <ArrowRight className={className ?? "h-5 w-5"} strokeWidth={2} />
);

export const ArrowLeftIcon: React.FC<{ className?: string }> = ({ className }) => (
  <ArrowLeft className={className ?? "h-5 w-5"} strokeWidth={2} />
);

export const MailIcon: React.FC<{ className?: string }> = ({ className }) => (
  <Mail className={className ?? "h-5 w-5"} strokeWidth={1.9} />
);
