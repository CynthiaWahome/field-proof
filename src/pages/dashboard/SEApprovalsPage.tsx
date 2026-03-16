import ApprovalFlow from '@/components/admin/ApprovalFlow';

const SEApprovalsPage = () => (
  <ApprovalFlow
    pendingStatus="pending_se"
    approvedStatus="pending_zsm"
    signatureField="se_signed_photo_url"
    roleLabel="se"
  />
);

export default SEApprovalsPage;
