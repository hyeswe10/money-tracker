// 고정 항목(구독) 삭제 시 지난 내역을 남길지 함께 지울지 고르기
const RuleDeleteChoice = ({ name, onChoose, onCancel }) => (
  <li className="rule-delete" role="group" aria-label={`'${name}' 삭제`}>
    <p className="rule-delete__text">
      <strong>&lsquo;{name}&rsquo;</strong>을(를) 삭제할까요? 아직 날짜가 안 된 내역은 함께 삭제됩니다.
    </p>
    <div className="rule-delete__actions">
      <button type="button" className="btn btn--ghost" onClick={() => onChoose({ withPast: false })}>
        지난 내역은 남기기
        <small>해지·종료한 경우</small>
      </button>
      <button type="button" className="btn rule-delete__danger" onClick={() => onChoose({ withPast: true })}>
        지난 내역까지 삭제
        <small>잘못·중복 등록한 경우</small>
      </button>
    </div>
    <button type="button" className="rule-delete__cancel" onClick={onCancel}>
      취소
    </button>
  </li>
);

export default RuleDeleteChoice;
