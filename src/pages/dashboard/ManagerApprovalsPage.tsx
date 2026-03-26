import ApprovalFlow from '@/components/admin/ApprovalFlow';
import { APPROVAL_STATUS } from '@/lib/constants';

const ManagerApprovalsPage = () => (
  <ApprovalFlow
    pendingStatus={APPROVAL_STATUS.PENDING_MANAGER}
    approvedStatus={APPROVAL_STATUS.LOCKED}
    signatureField="manager_signed_url"
    roleLabel="manager"
    lockOnApprove
  />
);

export default ManagerApprovalsPage;
