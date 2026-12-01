
import type { Assertion } from "../../lib/api/assertions";

type Props = {
 rules: Assertion[];
 onChange: (rules: Assertion[]) => void;
 disabled: boolean;
};

const MAX_ASSERTIONS = 20;

export default function AssertionSettings({
                                           rules,
                                           onChange,
                                           disabled,
                                          }: Props) {
 /* ========================================
    Assertion Handlers
 ======================================== */

 function updateRule(index: number, rule: Assertion) {
  onChange(
      rules.map((currentRule, currentIndex) =>
          currentIndex === index ? rule : currentRule
      )
  );
 }

 function addRule() {
  onChange([
   ...rules,
   {
    kind: "status",
    value: 200,
   },
  ]);
 }

 function removeRule(index: number) {
  onChange(
      rules.filter((_, currentIndex) => currentIndex !== index)
  );
 }

 /* ========================================
    Assertion Type
 ======================================== */

 function handleKindChange(index: number, kind: string) {
  switch (kind) {
   case "status":
    updateRule(index, {
     kind: "status",
     value: 200,
    });
    break;

   case "exists":
    updateRule(index, {
     kind: "exists",
     path: "",
    });
    break;

   default:
    updateRule(index, {
     kind: "equals",
     path: "",
     value: true,
    });
    break;
  }
 }

 /* ========================================
    Expected Value Type
 ======================================== */

 function handleValueTypeChange(
     index: number,
     rule: Extract<Assertion, { kind: "equals" }>,
     valueType: string
 ) {
  switch (valueType) {
   case "null":
    updateRule(index, {
     ...rule,
     value: null,
    });
    break;

   case "boolean":
    updateRule(index, {
     ...rule,
     value: true,
    });
    break;

   case "number":
    updateRule(index, {
     ...rule,
     value: 0,
    });
    break;

   default:
    updateRule(index, {
     ...rule,
     value: "",
    });
    break;
  }
 }

 /* ========================================
    Render
 ======================================== */

 return (
     <fieldset
         disabled={disabled}
         className="field"
         style={{ minWidth: 0 }}
     >
      <legend>응답 검증 (Assertions)</legend>

      <small>
       모든 조건을 검증합니다.
       JSON 경로 예: data.items.0.id.
       값 일치는 자료형까지 비교합니다.
       민감한 값은 입력하지 마세요.
       검증 조건은 저장되지 않습니다.
      </small>

      {/* 응답 검증 목록 */}
      {rules.map((rule, index) => (
          <div
              key={index}
              className="field"
          >
           <label>검증 {index + 1}</label>

           {/* 검증 유형 선택 */}
           <select
               aria-label={`검증 ${index + 1} 유형`}
               value={rule.kind}
               onChange={(event) => {
                handleKindChange(
                    index,
                    event.target.value
                );
               }}
           >
            <option value="status">
             HTTP 상태 코드 일치
            </option>

            <option value="exists">
             JSON 필드 존재
            </option>

            <option value="equals">
             JSON 값 일치
            </option>
           </select>

           {/* HTTP 상태 코드 검증 */}
           {rule.kind === "status" && (
               <input
                   aria-label="기대 상태 코드"
                   type="number"
                   min={100}
                   max={599}
                   value={rule.value}
                   onChange={(event) => {
                    updateRule(index, {
                     ...rule,
                     value: Number(event.target.value),
                    });
                   }}
               />
           )}

           {/* JSON 경로 설정 */}
           {rule.kind !== "status" && (
               <input
                   aria-label="JSON 경로"
                   maxLength={256}
                   value={rule.path}
                   onChange={(event) => {
                    updateRule(index, {
                     ...rule,
                     path: event.target.value,
                    });
                   }}
               />
           )}

           {/* JSON 값 일치 검증 */}
           {rule.kind === "equals" && (
               <>
                {/* 기대값 자료형 */}
                <select
                    aria-label="기대값 자료형"
                    value={
                     rule.value === null
                         ? "null"
                         : typeof rule.value
                    }
                    onChange={(event) => {
                     handleValueTypeChange(
                         index,
                         rule,
                         event.target.value
                     );
                    }}
                >
                 <option value="string">
                  문자열
                 </option>

                 <option value="number">
                  숫자
                 </option>

                 <option value="boolean">
                  Boolean
                 </option>

                 <option value="null">
                  null
                 </option>
                </select>

                {/* Boolean 기대값 */}
                {typeof rule.value === "boolean" && (
                    <select
                        aria-label="기대값"
                        value={String(rule.value)}
                        onChange={(event) => {
                         updateRule(index, {
                          ...rule,
                          value: event.target.value === "true",
                         });
                        }}
                    >
                     <option value="true">
                      true
                     </option>

                     <option value="false">
                      false
                     </option>
                    </select>
                )}

                {/* 문자열 및 숫자 기대값 */}
                {rule.value !== null &&
                    typeof rule.value !== "boolean" && (
                        <input
                            aria-label="기대값"
                            type={
                             typeof rule.value === "number"
                                 ? "number"
                                 : "text"
                            }
                            maxLength={1024}
                            value={rule.value}
                            onChange={(event) => {
                             const value =
                                 typeof rule.value === "number"
                                     ? Number(event.target.value)
                                     : event.target.value;

                             updateRule(index, {
                              ...rule,
                              value,
                             });
                            }}
                        />
                    )}
               </>
           )}

           {/* 검증 삭제 */}
           <button
               type="button"
               onClick={() => removeRule(index)}
           >
            검증 삭제
           </button>
          </div>
      ))}

      {/* 검증 추가 */}
      <button
          type="button"
          disabled={
              disabled || rules.length >= MAX_ASSERTIONS
          }
          onClick={addRule}
      >
       + 응답 검증 추가
      </button>
     </fieldset>
 );
}
