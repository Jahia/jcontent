<%@ page language="java" contentType="text/html;charset=UTF-8" %>
<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<%--@elvariable id="renderContext" type="org.jahia.services.render.RenderContext"--%>
<c:choose>
    <c:when test="${renderContext.request.getAttribute('ce_preview') != null}">
        <div data-ce-preview-probe="set">ce_preview probe: set</div>
    </c:when>
    <c:otherwise>
        <div data-ce-preview-probe="missing">ce_preview probe: missing</div>
    </c:otherwise>
</c:choose>
