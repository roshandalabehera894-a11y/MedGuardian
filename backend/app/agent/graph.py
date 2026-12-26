from __future__ import annotations

from typing import Literal
from langgraph.graph import END, START, StateGraph

from app.agent.nodes.composer import care_plan_and_dispute_composer
from app.agent.nodes.critic import clinical_safety_and_audit_critic
from app.agent.nodes.executor import biomedical_and_billing_tool_executor
from app.agent.nodes.hitl import human_in_the_loop_gate
from app.agent.nodes.intake import multimodal_intake_agent
from app.agent.nodes.planner import audit_planner_agent
from app.agent.state import AuditState


def _route_after_critic(state: AuditState) -> Literal["audit_planner_agent", "care_plan_and_dispute_composer"]:
    max_iters = int(state.get("max_iterations") or 3)
    iteration = int(state.get("iteration_count") or 1)
    if state.get("critic_loop_needed") and iteration <= max_iters:
        return "audit_planner_agent"
    return "care_plan_and_dispute_composer"


def build_medguardian_graph():
    builder = StateGraph(AuditState)

    builder.add_node("multimodal_intake_agent", multimodal_intake_agent)
    builder.add_node("audit_planner_agent", audit_planner_agent)
    builder.add_node("biomedical_and_billing_tool_executor", biomedical_and_billing_tool_executor)
    builder.add_node("clinical_safety_and_audit_critic", clinical_safety_and_audit_critic)
    builder.add_node("care_plan_and_dispute_composer", care_plan_and_dispute_composer)
    builder.add_node("human_in_the_loop_gate", human_in_the_loop_gate)

    builder.add_edge(START, "multimodal_intake_agent")
    builder.add_edge("multimodal_intake_agent", "audit_planner_agent")
    builder.add_edge("audit_planner_agent", "biomedical_and_billing_tool_executor")
    builder.add_edge("biomedical_and_billing_tool_executor", "clinical_safety_and_audit_critic")
    builder.add_conditional_edges(
        "clinical_safety_and_audit_critic",
        _route_after_critic,
        {
            "audit_planner_agent": "audit_planner_agent",
            "care_plan_and_dispute_composer": "care_plan_and_dispute_composer",
        },
    )
    builder.add_edge("care_plan_and_dispute_composer", "human_in_the_loop_gate")
    builder.add_edge("human_in_the_loop_gate", END)

    return builder.compile()


medguardian_graph = build_medguardian_graph()
